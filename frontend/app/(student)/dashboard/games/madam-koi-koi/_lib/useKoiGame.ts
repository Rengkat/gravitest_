"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "@/lib/api/games";
import { extractErrorMessage } from "@/lib/api/client";
import { bedForCase } from "./sound";
import { useKoiSound } from "./useKoiSound";

// ─────────────────────────────────────────────────────────────────────────────
// The whole game flow. Components only render this state.
//
//  • The SERVER is the authority: it deals the states, owns the clock, scores
//    answers and decides interrogations/the final chase. This hook animates what
//    it is told; it never decides what is correct.
//  • Countdowns come from deadlines held in refs, ticked by one interval, so
//    time-up can never act on a stale question.
//  • Every async sequence checks a generation counter, so a late response can't
//    touch a game that was left, restarted or unmounted.
// ─────────────────────────────────────────────────────────────────────────────

export type Phase =
  | "loading"
  | "menu" // intro / main menu
  | "starting"
  | "playing" // a clue is on screen (map intro / question / interrogation / reveal are modal layers)
  | "ended";

export type MapMode = "intro" | "peek" | "reveal";

export interface MapModalState {
  mode: MapMode;
  title: string;
  wrong?: boolean;
  /** The reveal card (the answer's facts), only in reveal mode. */
  fact?: NonNullable<api.KoiAnswerResponse["correct"]>;
  cta: string;
}

export interface Feedback {
  key: number;
  text: string;
  correct: boolean;
}

export interface ConfettiPiece {
  id: number;
  left: number;
  size: number;
  color: string;
  duration: number;
  delay: number;
  radius: string;
}

const CONFETTI_COLORS = ["#f5c518", "#e8720c", "#27ae60", "#c0392b", "#ff9f45", "#f0e6cc"];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Auto-close delays used to be one short fixed number, so slower readers lost the card before
// they finished it. The delay is now whatever the admin set OR the time needed to read the
// text on the card, whichever is longer, and it stops completely once the player touches the card.
const MIN_INTRO_MS = 6000;
const MIN_REVEAL_MS = 7000;
const MAX_AUTO_MS = 20000;
const readingMs = (text: string, floor: number, configured = 0) => {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const needed = 2500 + words * 330; // ~180 wpm plus time to look at the map
  return Math.min(MAX_AUTO_MS, Math.max(floor, configured, needed));
};

export function useKoiGame() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [config, setConfig] = useState<api.KoiConfig | null>(null);
  const [map, setMap] = useState<api.KoiMap | null>(null);
  const [stats, setStats] = useState<api.KoiStats | null>(null);
  const [resumable, setResumable] = useState<api.KoiView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const [view, setView] = useState<api.KoiView | null>(null);
  const [answered, setAnswered] = useState(false); // an answer is in flight or being revealed
  const [revealed, setRevealed] = useState<api.KoiAnswerResponse | null>(null);
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [mapModal, setMapModal] = useState<MapModalState | null>(null);
  const [autoCloseMs, setAutoCloseMs] = useState<number | null>(null); // drives the CTA countdown bar
  const [hintHtml, setHintHtml] = useState<string | null>(null);
  const [interrogation, setInterrogation] = useState<{
    data: api.KoiInterrogation;
    result: { isCorrect: boolean; correctIndex: number; selected: number } | null;
  } | null>(null);
  const [howtoOpen, setHowtoOpen] = useState(false);
  const [end, setEnd] = useState<api.KoiEndSummary | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [streakBanner, setStreakBanner] = useState<{ key: number; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);

  const { sound, enabled: soundOn, unlocked, toggle: toggleSound } = useKoiSound(config?.soundDefaultOn ?? true);

  // Refs read by the timer and by async sequences (never stale).
  const viewRef = useRef<api.KoiView | null>(null);
  const answeredRef = useRef(false);
  const deadlineRef = useRef<number | null>(null);
  const frozenRef = useRef(false); // interrogation open: the display clock is paused
  const genRef = useRef(0);
  const timeUpFiredRef = useRef(false);
  const lastTickRef = useRef<number | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceFn = useRef<(() => void) | null>(null);
  const mapAutoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timeUpHandlerRef = useRef<() => Promise<void>>(async () => {});
  viewRef.current = view;
  answeredRef.current = answered;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const flash = useCallback((text: string, correct: boolean) => {
    const key = Date.now();
    setFeedback({ key, text, correct });
    setTimeout(() => setFeedback((f) => (f && f.key === key ? null : f)), 1800);
  }, []);

  const spawnConfetti = useCallback(() => {
    const base = Date.now();
    setConfetti(
      Array.from({ length: 70 }, (_, i) => ({
        id: base + i,
        left: Math.random() * 100,
        size: 6 + Math.random() * 8,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        duration: 2.2 + Math.random() * 2.4,
        delay: Math.random() * 0.9,
        radius: Math.random() > 0.5 ? "50%" : "2px",
      })),
    );
    setTimeout(() => setConfetti([]), 6500);
  }, []);

  // ── Lobby ───────────────────────────────────────────────────────────────────
  const loadLobby = useCallback(async () => {
    setLoadError(null);
    try {
      const [cfg, mp, st, active] = await Promise.all([
        api.getKoiConfig(),
        api.getKoiMap(),
        api.getMyKoiStats().catch(() => null),
        api.getActiveKoiSession().catch(() => null),
      ]);
      setConfig(cfg);
      setMap(mp);
      setStats(st);
      setResumable(active);
    } catch (err) {
      setLoadError(extractErrorMessage(err));
    } finally {
      setPhase((p) => (p === "loading" ? "menu" : p));
    }
  }, []);

  useEffect(() => {
    void loadLobby();
    return () => {
      genRef.current++;
      [advanceTimer, mapAutoTimer, toastTimer].forEach((t) => t.current && clearTimeout(t.current));
      sound.stopAll(250);
    };
  }, [loadLobby, sound]);

  // ── Clocks ──────────────────────────────────────────────────────────────────
  const armDeadline = useCallback((seconds: number | null) => {
    timeUpFiredRef.current = false;
    lastTickRef.current = null;
    deadlineRef.current = seconds === null ? null : Date.now() + seconds * 1000;
    setTimeLeft(seconds);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      const deadline = deadlineRef.current;
      if (deadline === null || frozenRef.current || answeredRef.current || !viewRef.current) return;
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      // Warning ticks: the last 5 s of a clue, the last 10 s of the final chase (as in the prototype).
      const warnAt = viewRef.current.kind === "final" ? 10 : 5;
      if (left > 0 && left <= warnAt && lastTickRef.current !== left) {
        lastTickRef.current = left;
        sound.tick();
      }
      if (left <= 0 && !timeUpFiredRef.current) {
        timeUpFiredRef.current = true;
        void timeUpHandlerRef.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [sound]);

  // ── Music follows the game ──────────────────────────────────────────────────
  useEffect(() => {
    if (!unlocked || !soundOn) return;
    if (phase === "menu" || phase === "starting" || phase === "loading") sound.play("lobby");
    else if (phase === "playing" && view) {
      if (interrogation) sound.play("interrogation");
      else if (view.kind === "final") sound.play("finalChase");
      else sound.play(bedForCase(view.index, Math.max(1, view.total - (config?.finalChase.enabled ? 1 : 0))));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, view?.kind, view?.index, interrogation !== null, unlocked, soundOn]);

  // ── Presenting a state ──────────────────────────────────────────────────────
  const clearTimers = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    if (mapAutoTimer.current) clearTimeout(mapAutoTimer.current);
    advanceFn.current = null;
  };

  /** The clue clock starts (server-side too) once the map intro closes. */
  const beginQuestionPhase = useCallback(async () => {
    const v = viewRef.current;
    if (!v || v.kind !== "round") return;
    if (mapAutoTimer.current) clearTimeout(mapAutoTimer.current);
    const gen = genRef.current;
    setMapModal(null);
    setAutoCloseMs(null);
    armDeadline(v.timerSeconds); // optimistic: the server's reply corrects it
    try {
      const r = await api.beginKoiRound(v.sessionId);
      if (gen !== genRef.current) return;
      if (!answeredRef.current) armDeadline(r.secondsLeft);
    } catch {
      /* the server falls back to its own clock; keep playing */
    }
  }, [armDeadline]);

  const presentView = useCallback(
    (v: api.KoiView, opts: { resume?: boolean } = {}) => {
      setView(v);
      setAnswered(false);
      setRevealed(null);
      setChosenKey(null);
      setHintHtml(null);
      setInterrogation(null);
      frozenRef.current = false;
      if (v.kind === "final") {
        // No map intro in the final chase: its whole-chase clock is already running.
        setMapModal(null);
        armDeadline(v.secondsLeft);
        return;
      }
      if (opts.resume && v.clockStarted) {
        setMapModal(null);
        armDeadline(v.secondsLeft);
        return;
      }
      armDeadline(v.timerSeconds); // shown, not ticking, until the intro closes
      deadlineRef.current = null;
      const introText = `Reports place ${config?.characterName ?? "her"} somewhere in the ${v.zoneName}. Study the zone, then go question the witness.`;
      const ms = readingMs(introText, MIN_INTRO_MS, config?.mapIntroMs);
      setMapModal({ mode: "intro", title: "\uD83D\uDEA8 New Sighting", cta: "Let's Investigate \u25B8" });
      setAutoCloseMs(ms);
      mapAutoTimer.current = setTimeout(() => void beginQuestionPhase(), ms);
    },
    [armDeadline, beginQuestionPhase, config?.mapIntroMs, config?.characterName],
  );

  // ── Start / resume ──────────────────────────────────────────────────────────
  const startGame = useCallback(async () => {
    if (phase !== "menu") return;
    const gen = ++genRef.current;
    clearTimers();
    setStartError(null);
    setEnd(null);
    setPhase("starting");
    sound.unlock();
    try {
      const v = await api.startKoiSession();
      if (gen !== genRef.current) return;
      setResumable(null);
      setPhase("playing");
      presentView(v);
    } catch (err) {
      if (gen !== genRef.current) return;
      setStartError(extractErrorMessage(err));
      setPhase("menu");
      void loadLobby();
    }
  }, [loadLobby, phase, presentView, sound]);

  const resumeGame = useCallback(async () => {
    if (!resumable || phase !== "menu") return;
    genRef.current++;
    sound.unlock();
    setEnd(null);
    setPhase("playing");
    const v = resumable;
    setResumable(null);
    presentView(v, { resume: true });
    // An interrogation left open: reopen it.
    if (v.kind === "round" && v.interrogationOpen) void openInterrogation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumable, phase, presentView, sound]);

  // ── Ending ──────────────────────────────────────────────────────────────────
  const finish = useCallback(
    (summary: api.KoiEndSummary) => {
      clearTimers();
      deadlineRef.current = null;
      setMapModal(null);
      setEnd(summary);
      setPhase("ended");
      setView(null);
      setStats((s) =>
        s
          ? {
              ...s,
              highScore: Math.max(s.highScore, summary.score),
              gamesPlayed: s.gamesPlayed + 1,
              gamesWon: s.gamesWon + (summary.won ? 1 : 0),
              hasGameInProgress: false,
            }
          : s,
      );
      if (summary.won) {
        sound.streak();
        setTimeout(() => sound.streak(), 350);
        sound.play("victory");
        spawnConfetti();
      } else if (summary.reason === "walked_away") {
        sound.stopMusic(500);
      } else {
        sound.play("defeat");
      }
    },
    [sound, spawnConfetti],
  );

  // ── Advancing after a reveal ────────────────────────────────────────────────
  const triggerAdvance = useCallback(() => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    const fn = advanceFn.current;
    advanceFn.current = null;
    setMapModal(null);
    setAutoCloseMs(null);
    fn?.();
  }, []);

  /** The player touched / scrolled the card: they're reading, so never close it on them. */
  const holdModal = useCallback(() => {
    if (mapAutoTimer.current) clearTimeout(mapAutoTimer.current);
    if (advanceTimer.current) clearTimeout(advanceTimer.current); // advanceFn is kept: the Next button still works
    setAutoCloseMs(null);
  }, []);

  const scheduleAdvance = useCallback(
    (fn: () => void, delay: number) => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      advanceFn.current = fn;
      advanceTimer.current = setTimeout(triggerAdvance, delay);
    },
    [triggerAdvance],
  );

  // ── Answering ───────────────────────────────────────────────────────────────
  // key === null means the clock reached zero.
  const submit = useCallback(
    async (key: string | null) => {
      const v = viewRef.current;
      if (!v || answeredRef.current) return;
      const gen = genRef.current;
      answeredRef.current = true;
      setAnswered(true);
      setChosenKey(key);
      if (mapAutoTimer.current) clearTimeout(mapAutoTimer.current);

      let res: api.KoiAnswerResponse | null = null;
      for (let attempt = 0; attempt < 3 && !res; attempt++) {
        try {
          res = await api.submitKoiAnswer(v.sessionId, key);
        } catch (err) {
          const msg = extractErrorMessage(err);
          if (key === null && /time left/i.test(msg) && attempt < 2) {
            await sleep(1100); // reported a hair before the server's clock agrees
            if (gen !== genRef.current) return;
            continue;
          }
          if (gen !== genRef.current) return;
          showToast(msg);
          answeredRef.current = false;
          setAnswered(false);
          setChosenKey(null);
          // Out of sync with the server (game ended elsewhere, interrogation open...): recover.
          if (/already ended|not available|interrogation/i.test(msg)) {
            const active = await api.getActiveKoiSession().catch(() => null);
            if (gen !== genRef.current) return;
            if (active) presentView(active, { resume: true });
            else {
              setView(null);
              setPhase("menu");
              void loadLobby();
            }
          } else if (key === null) {
            timeUpFiredRef.current = false;
          }
          return;
        }
      }
      if (!res || gen !== genRef.current) return;
      setRevealed(res);
      deadlineRef.current = null;
      if (mapAutoTimer.current) clearTimeout(mapAutoTimer.current);

      // ── Final chase: quick per-clue feedback, no map card ──
      if (res.kind === "final") {
        if (res.timedOut) {
          sound.wrong();
          flash("TIME'S UP!", false);
        } else if (res.isCorrect) {
          sound.correct();
          flash("CORRECT!", true);
        } else {
          sound.wrong();
          flash("WRONG!", false);
        }
        await sleep(res.end ? 900 : 1600);
        if (gen !== genRef.current) return;
        if (res.end) finish(res.end);
        else if (res.next) presentView(res.next);
        return;
      }

      // ── Normal round ──
      const cfg = config!;
      if (res.timedOut) {
        sound.wrong();
        flash("TIME'S UP!", false);
      } else if (res.isCorrect) {
        sound.correct();
        if (res.streakBonus) {
          sound.streak();
          setStreakBanner({ key: Date.now(), text: `STREAK BONUS! +${cfg.points.streakBonus} pts` });
          setTimeout(() => setStreakBanner(null), 3200);
        }
        flash(`CORRECT! +${res.points - (res.streakBonus ? cfg.points.streakBonus : 0)}`, true);
      } else {
        sound.wrong();
        flash(`WRONG! ${res.points} pts`, false);
      }
      if (res.newAchievements.length) showToast(`\u2605 ${res.newAchievements.map((a) => a.name).join(", ")}`);

      await sleep(900); // let the banner and the choice colours land before the card covers them
      if (gen !== genRef.current) return;
      const ending = !!res.end;
      const f = res.correct;
      const factText = f ? `This was ${f.name}. ${f.name} ${f.capital} ${f.slogan} ${f.minerals} ${f.notable}` : "";
      const revealDelay = readingMs(factText, MIN_REVEAL_MS, cfg.revealMs);
      if (res.correct) {
        setAutoCloseMs(revealDelay);
        setMapModal({
          mode: "reveal",
          title: res.timedOut ? "\u23F0 Time's Up!" : res.isCorrect ? "\u2705 Case Closed!" : "\u274C She Got Away!",
          wrong: !res.isCorrect,
          fact: res.correct,
          cta: ending ? "See Results \u25B8" : "Next Case \u25B8",
        });
      }
      scheduleAdvance(() => {
        if (gen !== genRef.current) return;
        if (res!.end) finish(res!.end);
        else if (res!.next) presentView(res!.next);
      }, revealDelay);
    },
    [config, finish, flash, loadLobby, presentView, scheduleAdvance, showToast, sound],
  );

  timeUpHandlerRef.current = async () => {
    setInterrogation(null);
    await submit(null);
  };

  const pick = useCallback(
    (key: string) => {
      if (answeredRef.current || interrogation || phase !== "playing") return;
      void submit(key);
    },
    [interrogation, phase, submit],
  );

  // ── Hint / skip ─────────────────────────────────────────────────────────────
  const revealHint = useCallback(async () => {
    const v = viewRef.current;
    if (!v || answeredRef.current) return;
    try {
      const r = await api.useKoiHint(v.sessionId);
      setHintHtml(r.hint);
      setView((cur) => (cur ? { ...cur, hinted: true, state: { ...cur.state, hintsLeft: r.hintsLeft } } : cur));
    } catch (err) {
      showToast(extractErrorMessage(err));
    }
  }, [showToast]);

  const skip = useCallback(async () => {
    const v = viewRef.current;
    if (!v || answeredRef.current || v.kind !== "round") return;
    const gen = genRef.current;
    answeredRef.current = true;
    setAnswered(true);
    deadlineRef.current = null;
    try {
      const r = await api.skipKoiClue(v.sessionId);
      if (gen !== genRef.current) return;
      if (r.end) finish(r.end);
      else if (r.next) {
        await sleep(500);
        if (gen === genRef.current) presentView(r.next);
      }
    } catch (err) {
      if (gen !== genRef.current) return;
      showToast(extractErrorMessage(err));
      answeredRef.current = false;
      setAnswered(false);
    }
  }, [finish, presentView, showToast]);

  // ── Map peek ────────────────────────────────────────────────────────────────
  const peekMap = useCallback(() => {
    if (answeredRef.current || viewRef.current?.kind === "final") return;
    if (mapAutoTimer.current) clearTimeout(mapAutoTimer.current);
    setAutoCloseMs(null);
    setMapModal({ mode: "peek", title: "\uD83D\uDDFA\uFE0F Case Map", cta: "Close" });
  }, []);

  const mapCta = useCallback(() => {
    if (!mapModal) return;
    if (mapModal.mode === "intro") void beginQuestionPhase();
    else if (mapModal.mode === "peek") setMapModal(null);
    else triggerAdvance();
  }, [beginQuestionPhase, mapModal, triggerAdvance]);

  // ── Interrogation ───────────────────────────────────────────────────────────
  async function openInterrogation() {
    const v = viewRef.current;
    if (!v || v.kind !== "round" || answeredRef.current) return;
    try {
      const data = await api.getKoiInterrogation(v.sessionId);
      frozenRef.current = true; // the prototype pauses the clock while you question the witness
      setInterrogation({ data, result: null });
    } catch (err) {
      showToast(extractErrorMessage(err));
    }
  }

  const answerInterrogation = useCallback(
    async (selected: number) => {
      const v = viewRef.current;
      if (!v || !interrogation || interrogation.result) return;
      try {
        const r = await api.answerKoiInterrogation(v.sessionId, selected);
        setInterrogation((cur) => (cur ? { ...cur, result: { isCorrect: r.isCorrect, correctIndex: r.correctIndex, selected } } : cur));
        if (r.isCorrect) sound.correct();
        else sound.wrong();
        setView((cur) =>
          cur && cur.kind === "round"
            ? { ...cur, interrogationReady: false, interrogationOpen: false, state: { ...cur.state, hintsLeft: r.hintsLeft } }
            : cur,
        );
      } catch (err) {
        showToast(extractErrorMessage(err));
      }
    },
    [interrogation, showToast, sound],
  );

  const closeInterrogation = useCallback(() => {
    const v = viewRef.current;
    setInterrogation(null);
    frozenRef.current = false;
    // The server restarts the clue clock in full when the interrogation ends (as the prototype does).
    if (v && v.kind === "round") armDeadline(v.timerSeconds);
  }, [armDeadline]);

  // ── Navigation ──────────────────────────────────────────────────────────────
  const backToMenu = useCallback(() => {
    genRef.current++;
    clearTimers();
    setEnd(null);
    setView(null);
    setConfetti([]);
    setPhase("menu");
    void loadLobby();
  }, [loadLobby]);

  const newInvestigation = useCallback(() => {
    genRef.current++;
    clearTimers();
    setEnd(null);
    setView(null);
    setConfetti([]);
    setPhase("menu");
    // startGame only runs from the menu phase; defer one tick so the phase change is seen.
    setTimeout(() => void startRef.current(), 0);
  }, []);
  const startRef = useRef<() => Promise<void>>(async () => {});
  startRef.current = startGame;

  return {
    phase,
    config,
    map,
    stats,
    resumable,
    loadError,
    startError,
    view,
    answered,
    revealed,
    chosenKey,
    timeLeft,
    mapModal,
    autoCloseMs,
    holdModal,
    hintHtml,
    interrogation,
    howtoOpen,
    setHowtoOpen,
    end,
    feedback,
    streakBanner,
    toast,
    confetti,
    soundOn,
    toggleSound,
    startGame,
    resumeGame,
    pick,
    revealHint,
    skip,
    peekMap,
    mapCta,
    openInterrogation,
    answerInterrogation,
    closeInterrogation,
    backToMenu,
    newInvestigation,
    reload: loadLobby,
  };
}

export type KoiGameApi = ReturnType<typeof useKoiGame>;
