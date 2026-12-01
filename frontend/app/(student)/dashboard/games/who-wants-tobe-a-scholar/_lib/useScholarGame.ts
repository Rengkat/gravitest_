"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as gamesApi from "@/lib/api/games";
import { extractErrorMessage } from "@/lib/api/client";
import { bedForQuestion } from "./sound";
import { useScholarSound } from "./useScholarSound";

// ─────────────────────────────────────────────────────────────────────────────
// The whole game flow lives here; components only render this state.
//
// Design rules (the previous page broke every one of them):
//  • The SERVER is the authority. It owns the question order, the clock, the
//    lifeline results and the scoring; this hook only animates what it is told.
//  • The countdown is derived from a deadline kept in a ref — never from a
//    callback that closes over state — so time-up can't act on a stale question.
//  • Every async sequence checks a generation counter, so a late response can't
//    touch a game that was left, restarted or unmounted.
// ─────────────────────────────────────────────────────────────────────────────

export type Phase =
  | "loading" // fetching config / subjects / resumable game
  | "select"
  | "intro" // "Let's play" card, before the clock starts
  | "question" // waiting for the player
  | "locking" // answer sent, building suspense
  | "revealing" // right / wrong shown
  | "ended";

export type OptionVisualState = "" | "correct" | "wrong" | "dimmed" | "selecting" | "locked";

export type LifelineModal =
  | { kind: "phone"; step: "calling" | "answer"; label?: string; confidence?: number }
  | { kind: "crowd"; step: "voting" | "results"; poll?: Record<string, number>; correctHint?: string };

export interface GameResult {
  sessionId: string;
  won: boolean;
  reason: gamesApi.ScholarEndReason;
  prize: number;
  correctCount: number;
  total: number;
  xpEarned: number;
  subject: string;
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

const CONFETTI_COLORS = ["#FFD700", "#FFA500", "#FF6B6B", "#4AF7FF", "#00E87A", "#C0A0FF", "#FF88CC"];
const SUSPENSE_MS = 1300; // pick → reveal, as in the prototype
const INTRO_MS = 3200;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function useScholarGame() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [config, setConfig] = useState<gamesApi.ScholarConfig | null>(null);
  const [subjects, setSubjects] = useState<gamesApi.ScholarSubject[]>([]);
  const [stats, setStats] = useState<gamesApi.ScholarStats | null>(null);
  const [resumable, setResumable] = useState<gamesApi.ScholarSessionView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const [introSubject, setIntroSubject] = useState<string | null>(null);
  const [view, setView] = useState<gamesApi.ScholarSessionView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [reveal, setReveal] = useState<{ correctLabel: string | null; isCorrect: boolean; timedOut: boolean } | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [busyLifeline, setBusyLifeline] = useState(false);
  const [modal, setModal] = useState<LifelineModal | null>(null);
  const [quitOpen, setQuitOpen] = useState(false);
  const [howtoOpen, setHowtoOpen] = useState(false);
  const [result, setResult] = useState<GameResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [moneyFly, setMoneyFly] = useState<{ key: number; amount: number } | null>(null);
  const [milestone, setMilestone] = useState<{ key: number; amount: number } | null>(null);
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);
  const [swapKey, setSwapKey] = useState(0); // bumps when Skip swaps the question (drives the transition)

  const { sound, enabled: soundOn, unlocked, toggle: toggleSound } = useScholarSound(config?.soundDefaultOn ?? true);

  // Refs: what the timer and async sequences read, so they are never stale.
  const phaseRef = useRef<Phase>("loading");
  const viewRef = useRef<gamesApi.ScholarSessionView | null>(null);
  const deadlineRef = useRef<number | null>(null);
  const genRef = useRef(0);
  const timeUpFiredRef = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timeUpHandlerRef = useRef<() => Promise<void>>(async () => {});
  phaseRef.current = phase;
  viewRef.current = view;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // ── Loading the lobby ───────────────────────────────────────────────────────
  const loadLobby = useCallback(async () => {
    setLoadError(null);
    try {
      const [cfg, subs, st, active] = await Promise.all([
        gamesApi.getScholarConfig(),
        gamesApi.getScholarSubjects(),
        gamesApi.getMyScholarStats().catch(() => null),
        gamesApi.getActiveScholarSession().catch(() => null),
      ]);
      setConfig(cfg);
      setSubjects(subs);
      setStats(st);
      setResumable(active);
    } catch (err) {
      setLoadError(extractErrorMessage(err));
    } finally {
      setPhase((p) => (p === "loading" ? "select" : p));
    }
  }, []);

  useEffect(() => {
    void loadLobby();
    return () => {
      genRef.current++; // abandon any in-flight sequence
      if (toastTimer.current) clearTimeout(toastTimer.current);
      sound.stopAll(250);
    };
  }, [loadLobby, sound]);

  // ── Countdown: derived from a deadline, ticking 4×/s ────────────────────────
  useEffect(() => {
    if (!view) {
      deadlineRef.current = null;
      setTimeLeft(null);
      return;
    }
    // New question (or Skip swap / resume): arm the clock from the server's remaining time.
    timeUpFiredRef.current = false;
    deadlineRef.current = view.secondsRemaining === null ? null : Date.now() + view.secondsRemaining * 1000;
    setTimeLeft(view.secondsRemaining);
    // Re-arm only when the question itself changes, not when hints update the same view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.sessionId, view?.question.id]);

  useEffect(() => {
    const id = setInterval(() => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const p = phaseRef.current;
      if (p !== "question") return; // frozen while locking / revealing
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      if (left <= 0 && !timeUpFiredRef.current) {
        timeUpFiredRef.current = true;
        void timeUpHandlerRef.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, []);

  // ── Music follows the game ──────────────────────────────────────────────────
  const restoreBed = useCallback(() => {
    const v = viewRef.current;
    if (!v) return;
    sound.unduck(500);
    sound.play(bedForQuestion(v.index, v.total));
  }, [sound]);

  useEffect(() => {
    if (!unlocked || !soundOn) return;
    if (howtoOpen) return; // the explainer owns the music while open
    if (phase === "select") sound.play("opening", { onEnded: () => sound.play("contestants") });
    else if (phase === "intro") sound.play("letsPlay");
    else if ((phase === "question" || phase === "locking") && view && !modal) {
      if (phase === "question") sound.unduck(600);
      sound.play(bedForQuestion(view.index, view.total));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, view?.index, view?.total, unlocked, soundOn, howtoOpen, modal === null]);

  useEffect(() => {
    if (!unlocked || !soundOn) return;
    if (howtoOpen) sound.play("explain", { restart: true });
    else sound.stop("explain", 400);
  }, [howtoOpen, unlocked, soundOn, sound]);

  // ── Effects ─────────────────────────────────────────────────────────────────
  const spawnConfetti = useCallback((count = 90) => {
    const base = Date.now();
    const pieces: ConfettiPiece[] = Array.from({ length: count }, (_, i) => ({
      id: base + i,
      left: Math.random() * 100,
      size: 6 + Math.random() * 8,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      duration: 2.2 + Math.random() * 2.4,
      delay: Math.random() * 0.9,
      radius: Math.random() > 0.5 ? "50%" : "2px",
    }));
    setConfetti(pieces);
    setTimeout(() => setConfetti([]), 6500);
  }, []);

  // ── Starting / resuming ─────────────────────────────────────────────────────
  const startGame = useCallback(
    async (subject: string) => {
      if (phaseRef.current !== "select") return;
      const gen = ++genRef.current;
      setStartError(null);
      setResult(null);
      setIntroSubject(subject);
      setPhase("intro");
      sound.unlock();

      // The clock only starts when the server creates the game, so the intro
      // plays FIRST — it must not eat into question 1's time.
      await sleep(INTRO_MS);
      if (gen !== genRef.current) return;
      try {
        const v = await gamesApi.startScholarSession(subject);
        if (gen !== genRef.current) return;
        setResumable(null);
        setSelected(null);
        setReveal(null);
        setModal(null);
        setView(v);
        setPhase("question");
      } catch (err) {
        if (gen !== genRef.current) return;
        setStartError(extractErrorMessage(err));
        setPhase("select");
        sound.stopMusic(300);
        void loadLobby();
      }
    },
    [loadLobby, sound],
  );

  const resumeGame = useCallback(() => {
    if (!resumable || phaseRef.current !== "select") return;
    genRef.current++;
    sound.unlock();
    setResult(null);
    setSelected(null);
    setReveal(null);
    setView(resumable);
    setResumable(null);
    setPhase("question");
  }, [resumable, sound]);

  // ── Ending a game ───────────────────────────────────────────────────────────
  const finish = useCallback(
    (r: GameResult) => {
      setResult(r);
      setPhase("ended");
      setView(null);
      setStats((s) =>
        s
          ? {
              ...s,
              highestScore: Math.max(s.highestScore, r.prize),
              gamesPlayed: s.gamesPlayed + 1,
              gamesWon: s.gamesWon + (r.won ? 1 : 0),
              hasGameInProgress: false,
            }
          : s,
      );
      if (r.won) {
        sound.duck(200);
        sound.play("milestone", { restart: true });
        sound.play("applause", { restart: true });
        spawnConfetti(140);
      } else {
        sound.unduck(100);
        if (r.reason === "walked_away" && r.prize > 0) {
          sound.stopMusic(500);
          sound.play("applause", { restart: true });
        } else {
          sound.stopMusic(900);
        }
      }
    },
    [sound, spawnConfetti],
  );

  // ── Answering ───────────────────────────────────────────────────────────────
  // selectedLabel === null means the clock hit zero.
  const submit = useCallback(
    async (label: string | null) => {
      const v = viewRef.current;
      if (!v) return;
      const gen = genRef.current;
      setSelected(label);
      setPhase("locking");
      const started = Date.now();

      let res: gamesApi.ScholarAnswerResponse | null = null;
      for (let attempt = 0; attempt < 3 && !res; attempt++) {
        try {
          res = await gamesApi.submitScholarAnswer(v.sessionId, v.question.id, label);
        } catch (err) {
          const msg = extractErrorMessage(err);
          // Time-up reported a hair before the server's clock agrees: wait it out and retry.
          if (label === null && /time left/i.test(msg) && attempt < 2) {
            await sleep(1100);
            if (gen !== genRef.current) return;
            continue;
          }
          if (gen !== genRef.current) return;
          showToast(msg);
          // Out of sync with the server (game already ended elsewhere, etc.)? Recover from it.
          if (/already ended|not the current/i.test(msg)) {
            const active = await gamesApi.getActiveScholarSession().catch(() => null);
            if (gen !== genRef.current) return;
            if (active) {
              setView(active);
              setSelected(null);
              setPhase("question");
            } else {
              setView(null);
              setPhase("select");
              void loadLobby();
            }
          } else {
            setSelected(null);
            setPhase("question");
          }
          return;
        }
      }
      if (!res || gen !== genRef.current) return;

      // Suspense, as in the prototype — measured from the click, so a slow network doesn't add to it.
      if (label !== null) await sleep(Math.max(0, SUSPENSE_MS - (Date.now() - started)));
      if (gen !== genRef.current) return;

      setPhase("revealing");
      setReveal({ correctLabel: res.correctLabel, isCorrect: res.isCorrect, timedOut: res.timedOut });
      const total = v.total;

      if (res.isCorrect) {
        sound.duck(150);
        sound.play("applause", { restart: true });
        await sleep(1700);
        if (gen !== genRef.current) return;

        const prize = v.config.prizeLadder[v.index];
        setMoneyFly({ key: Date.now(), amount: prize });
        const isMilestone = v.config.milestoneIndexes.includes(v.index);

        if (res.status === "won" || !res.next) {
          await sleep(900);
          if (gen !== genRef.current) return;
          setMoneyFly(null);
          finish({
            sessionId: v.sessionId,
            won: true,
            reason: "jackpot",
            prize: res.prizeWon,
            correctCount: res.correctCount,
            total,
            xpEarned: res.xpEarned,
            subject: v.subject,
          });
          return;
        }

        if (isMilestone) {
          setMilestone({ key: Date.now(), amount: prize });
          spawnConfetti(60);
          sound.unduck(100);
          sound.play("milestone", { restart: true });
          showToast("★ Milestone secured!");
          await sleep(2800);
          if (gen !== genRef.current) return;
          setMilestone(null);
        } else {
          showToast("✓ Correct!");
          await sleep(900);
          if (gen !== genRef.current) return;
        }
        setMoneyFly(null);
        setSelected(null);
        setReveal(null);
        setView(res.next);
        setPhase("question");
        return;
      }

      // Wrong answer or timeout
      sound.stopMusic(700);
      if (res.timedOut) showToast("⏱ Time's up!");
      await sleep(2300);
      if (gen !== genRef.current) return;
      finish({
        sessionId: v.sessionId,
        won: false,
        reason: res.endReason ?? (res.timedOut ? "timeout" : "wrong"),
        prize: res.prizeWon,
        correctCount: res.correctCount,
        total,
        xpEarned: res.xpEarned,
        subject: v.subject,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finish, loadLobby, showToast, sound, spawnConfetti],
  );

  async function handleTimeUp() {
    // Close anything covering the board, then report time-up.
    setQuitOpen(false);
    setModal(null);
    sound.stop("lifelinePhone", 200);
    sound.stop("audienceVoting", 200);
    sound.stop("lifelineAudience", 200);
    await submit(null);
  }
  timeUpHandlerRef.current = handleTimeUp;

  const pick = useCallback(
    (label: string) => {
      if (phaseRef.current !== "question" || modal || quitOpen) return;
      void submit(label);
    },
    [modal, quitOpen, submit],
  );

  // ── Lifelines (results come from the server; the client only animates them) ──
  const activateLifeline = useCallback(
    async (id: gamesApi.ScholarLifelineId) => {
      const v = viewRef.current;
      if (!v || phaseRef.current !== "question" || busyLifeline) return;
      if (!v.config.lifelines[id] || v.lifelinesUsed[id]) return;
      const gen = genRef.current;
      setBusyLifeline(true);
      sound.unlock();

      try {
        if (id === "phone") {
          setModal({ kind: "phone", step: "calling" });
          sound.play("lifelinePhone", { restart: true });
          const [res] = await Promise.all([gamesApi.useScholarLifeline(v.sessionId, id), sleep(2000)]);
          if (gen !== genRef.current) return;
          setView((cur) => (cur && cur.question.id === res.view.question.id ? { ...cur, ...res.view } : cur));
          setModal({
            kind: "phone",
            step: "answer",
            label: res.view.hints?.phone?.label,
            confidence: res.view.hints?.phone?.confidence,
          });
        } else if (id === "crowd") {
          setModal({ kind: "crowd", step: "voting" });
          sound.play("lifelineAudience", { restart: true });
          const [res] = await Promise.all([gamesApi.useScholarLifeline(v.sessionId, id), sleep(2400)]);
          if (gen !== genRef.current) return;
          setView((cur) => (cur && cur.question.id === res.view.question.id ? { ...cur, ...res.view } : cur));
          setModal({ kind: "crowd", step: "results", poll: res.view.hints?.crowd });
          sound.play("audienceVoting", { restart: true });
        } else if (id === "ll50") {
          sound.duck(150);
          sound.play("lifeline5050", { restart: true, maxMs: 4500 });
          const res = await gamesApi.useScholarLifeline(v.sessionId, id);
          if (gen !== genRef.current) return;
          setView((cur) => (cur && cur.question.id === res.view.question.id ? { ...cur, ...res.view } : cur));
          showToast("Two wrong answers removed");
          setTimeout(() => sound.unduck(800), 3800);
        } else {
          sound.duck(150);
          sound.play("lifelineHost", { restart: true, maxMs: 4500 });
          const res = await gamesApi.useScholarLifeline(v.sessionId, id);
          if (gen !== genRef.current) return;
          setView(res.view); // new question id → the clock re-arms from the server's fresh time
          setSwapKey((k) => k + 1);
          showToast("Question swapped!");
          setTimeout(() => sound.unduck(800), 3800);
        }
      } catch (err) {
        if (gen !== genRef.current) return;
        setModal(null);
        sound.stop("lifelinePhone", 200);
        sound.stop("lifelineAudience", 200);
        sound.unduck(200);
        showToast(extractErrorMessage(err));
        restoreBed();
      } finally {
        setBusyLifeline(false);
      }
    },
    [busyLifeline, restoreBed, showToast, sound],
  );

  const closeModal = useCallback(() => {
    sound.stop("lifelinePhone", 400);
    sound.stop("lifelineAudience", 400);
    sound.stop("audienceVoting", 400);
    setModal(null);
    restoreBed();
  }, [restoreBed, sound]);

  // ── Quit ────────────────────────────────────────────────────────────────────
  const requestQuit = useCallback(() => {
    if (phaseRef.current === "question") setQuitOpen(true);
  }, []);
  const cancelQuit = useCallback(() => setQuitOpen(false), []);

  const confirmQuit = useCallback(async () => {
    const v = viewRef.current;
    if (!v) return;
    const gen = genRef.current;
    setQuitOpen(false);
    try {
      const res = await gamesApi.quitScholarSession(v.sessionId);
      if (gen !== genRef.current) return;
      finish({
        sessionId: v.sessionId,
        won: false,
        reason: "walked_away",
        prize: res.prizeWon,
        correctCount: v.index,
        total: v.total,
        xpEarned: res.xpEarned,
        subject: v.subject,
      });
    } catch (err) {
      if (gen !== genRef.current) return;
      showToast(extractErrorMessage(err));
    }
  }, [finish, showToast]);

  // ── Navigation between screens ──────────────────────────────────────────────
  const backToSelect = useCallback(() => {
    genRef.current++;
    setResult(null);
    setView(null);
    setSelected(null);
    setReveal(null);
    setConfetti([]);
    setPhase("select");
    void loadLobby();
  }, [loadLobby]);

  const playAgain = useCallback(
    (subject: string) => {
      genRef.current++;
      setResult(null);
      setView(null);
      setConfetti([]);
      phaseRef.current = "select"; // startGame only runs from the select phase
      void startGame(subject);
    },
    [startGame],
  );

  // ── Derived, for rendering ──────────────────────────────────────────────────
  const optionStates = useMemo<Record<string, OptionVisualState>>(() => {
    const out: Record<string, OptionVisualState> = {};
    if (!view) return out;
    const removed = view.hints?.removed ?? [];
    for (const o of view.question.options) {
      if (removed.includes(o.label)) out[o.label] = "dimmed";
    }
    if (phase === "locking" && selected) out[selected] = "selecting";
    if (phase === "revealing" && reveal) {
      if (reveal.correctLabel) out[reveal.correctLabel] = "correct";
      if (selected && !reveal.isCorrect && selected !== reveal.correctLabel) out[selected] = "wrong";
    }
    return out;
  }, [view, phase, selected, reveal]);

  return {
    phase,
    config,
    subjects,
    stats,
    resumable,
    loadError,
    startError,
    introSubject,
    view,
    optionStates,
    timeLeft,
    reveal,
    selected,
    modal,
    quitOpen,
    howtoOpen,
    setHowtoOpen,
    result,
    toast,
    moneyFly,
    milestone,
    confetti,
    swapKey,
    busyLifeline,
    soundOn,
    toggleSound,
    startGame,
    resumeGame,
    pick,
    activateLifeline,
    closeModal,
    requestQuit,
    cancelQuit,
    confirmQuit,
    backToSelect,
    playAgain,
    reload: loadLobby,
  };
}

export type ScholarGameApi = ReturnType<typeof useScholarGame>;
