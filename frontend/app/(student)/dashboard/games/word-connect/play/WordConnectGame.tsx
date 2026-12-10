"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useRouter } from "next/navigation";
import "@fontsource/fredoka-one/latin-400.css";
import "@fontsource-variable/nunito";
import "./word-connect.css";
import {
  quitWordConnectSession,
  startWordConnectSession,
  submitWordConnectWord,
  type WordConnectLevel,
  type WordConnectSubject,
  type WordConnectSubmitResponse,
} from "@/lib/api/games";
import {
  useRefreshGameData,
  useWordConnectConfig,
  useWordConnectSubjects,
} from "@/lib/hooks/useWordConnect";
import { useGameSound } from "@/lib/hooks/useGameSound";
import { buildGrid, computeTileSize, type TileSize } from "./wcGrid";

// ── timings copied from the original game ──────────────────────────────
const FLY_MS = 340; // letter flying into the answer row
const CHECK_DELAY_MS = 320; // pause after the last letter lands
const TILE_STAGGER_MS = 80; // tiles turning green one by one
const WRONG_RESET_MS = 480; // time before a wrong guess is cleared
const SHAKE_MS = 420;
const REVEAL_MS = 950; // pause after the last heart is lost
const CASH_ANIM_MS = 950;
const CONFETTI = ["#f0c040", "#7ecba1", "#7eb8e8", "#ef8c8c", "#c49fee", "#50d860", "#f7c59f", "#ff9040"];

interface Celebration {
  wordIndex: number;
  letters: string;
  kind: "win" | "reveal";
  /** How many letters have flipped to green so far. */
  progress: number;
}

interface Overlay {
  failed: boolean;
  earned: number;
  finished: boolean;
  total: number;
  xp?: number;
}

interface ActiveSubject {
  key: string;
  name: string;
  icon: string;
}

interface Props {
  /** Optional subject to start straight away (from a link on the landing page). */
  initialSubject?: string;
}

export default function WordConnectGame({ initialSubject }: Props) {
  const router = useRouter();
  const refreshGameData = useRefreshGameData();
  const { play, unlock, muted, toggleMute, soundAllowed } = useGameSound();
  const config = useWordConnectConfig();
  const subjects = useWordConnectSubjects();

  // ── session / level state (the server is the source of truth) ─────────
  const [subject, setSubject] = useState<ActiveSubject | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [level, setLevel] = useState<WordConnectLevel | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [lives, setLives] = useState(3);
  const [error, setError] = useState<string | null>(null);

  // ── per-word state ────────────────────────────────────────────────────
  const [guess, setGuess] = useState<Array<{ letter: string; tile: number }>>([]);
  const [landed, setLanded] = useState(0); // letters that have finished flying
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);

  // ── cash counter ──────────────────────────────────────────────────────
  const [cashShown, setCashShown] = useState(0);
  const [cashPop, setCashPop] = useState(false);

  const [tileSize, setTileSize] = useState<TileSize>({ size: 46, gap: 4, fontRem: 1.4 });

  // ── refs ──────────────────────────────────────────────────────────────
  const rootRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const timers = useRef<number[]>([]);
  const alive = useRef(true);
  const sessionRef = useRef<string | null>(null);
  const finishedRef = useRef(false);
  const pendingLevel = useRef<WordConnectLevel | null>(null);
  const levelEarned = useRef(0);
  const cashRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const autoStarted = useRef(false);

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (alive.current) fn();
    }, ms);
    timers.current.push(id);
  }, []);

  useEffect(() => {
    alive.current = true;
    const pending = timers.current;
    return () => {
      alive.current = false;
      pending.forEach((id) => window.clearTimeout(id));
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      // Leaving mid-game (nav away / tab closed in-app): keep what was earned.
      if (sessionRef.current && !finishedRef.current) {
        void quitWordConnectSession(sessionRef.current).catch(() => undefined);
      }
    };
  }, []);

  // ── derived ───────────────────────────────────────────────────────────
  const grid = useMemo(() => (level ? buildGrid(level.words) : null), [level]);
  const activeWord = level && level.activeWordIndex >= 0 ? level.words[level.activeWordIndex] : null;
  const wordLen = activeWord?.length ?? 0;
  const usedTiles = useMemo(() => new Set(guess.map((g) => g.tile)), [guess]);

  // Responsive tile sizing, as in the original sizeBoard().
  useLayoutEffect(() => {
    if (!grid) return;
    const measure = () => {
      const board = boardRef.current;
      let inner = 0;
      if (board) {
        const cs = getComputedStyle(board);
        inner = board.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      }
      setTileSize(computeTileSize(grid.rows, grid.cols, inner, window.innerHeight));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [grid]);

  // ── helpers ───────────────────────────────────────────────────────────
  const resetWordState = useCallback(() => {
    setGuess([]);
    setLanded(0);
    setBusy(false);
    setShake(false);
  }, []);

  const animateCash = useCallback(
    (to: number) => {
      const from = cashRef.current;
      cashRef.current = to;
      const t0 = performance.now();
      setCashPop(true);
      later(() => setCashPop(false), 600);
      const step = (t: number) => {
        if (!alive.current) return;
        const p = Math.min((t - t0) / CASH_ANIM_MS, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        setCashShown(Math.round(from + (to - from) * eased));
        if (p < 1) rafRef.current = requestAnimationFrame(step);
        else setCashShown(to);
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [later],
  );

  const confetti = useCallback(() => {
    for (let i = 0; i < 24; i++) {
      const p = document.createElement("div");
      const sz = 7 + Math.random() * 11;
      p.className = "wc-particle";
      p.style.cssText = `width:${sz}px;height:${sz}px;background:${CONFETTI[i % CONFETTI.length]};left:${
        8 + Math.random() * 84
      }%;top:${10 + Math.random() * 50}%;animation-duration:${0.9 + Math.random() * 0.7}s;animation-delay:${
        Math.random() * 0.4
      }s`;
      document.body.appendChild(p);
      window.setTimeout(() => p.remove(), 1900);
    }
  }, []);

  const flyLetter = useCallback((from: HTMLElement, pos: number, letter: string, done: () => void) => {
    const slot = rootRef.current?.querySelector<HTMLElement>(`[data-slot="${pos}"]`);
    if (!slot) {
      done();
      return;
    }
    const fr = from.getBoundingClientRect();
    const sr = slot.getBoundingClientRect();
    const clone = document.createElement("div");
    clone.className = "wc-fly";
    clone.textContent = letter;
    clone.style.left = `${fr.left}px`;
    clone.style.top = `${fr.top}px`;
    clone.style.width = `${fr.width}px`;
    clone.style.height = `${fr.height}px`;
    document.body.appendChild(clone);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clone.style.left = `${sr.left + sr.width / 2 - fr.width / 2}px`;
        clone.style.top = `${sr.top + sr.height / 2 - fr.height / 2}px`;
        clone.style.transform = "scale(.6)";
        clone.style.opacity = "0";
      }),
    );
    window.setTimeout(() => {
      clone.remove();
      done();
    }, FLY_MS);
  }, []);

  // ── starting a game ───────────────────────────────────────────────────
  const startGame = useCallback(
    async (s: Pick<WordConnectSubject, "subjectKey" | "subjectName" | "icon">) => {
      if (starting) return;
      unlock();
      play("click");
      setError(null);
      setStarting(s.subjectKey);
      try {
        const res = await startWordConnectSession(s.subjectKey);
        if (!alive.current) return;
        sessionRef.current = res.sessionId;
        finishedRef.current = false;
        setSessionId(res.sessionId);
        setSubject({ key: s.subjectKey, name: s.subjectName, icon: s.icon });
        setLevel(res.level);
        setLives(res.level.lives);
        resetWordState();
        setCelebration(null);
        setOverlay(null);
        pendingLevel.current = null;
        levelEarned.current = 0;
        cashRef.current = 0;
        setCashShown(0);
        play("start");
      } catch (e) {
        const msg = (e as { response?: { data?: { message?: string | string[] } } }).response?.data
          ?.message;
        setError(Array.isArray(msg) ? msg.join(" ") : (msg ?? "Couldn’t start the game. Please try again."));
      } finally {
        if (alive.current) setStarting(null);
      }
    },
    [starting, unlock, play, resetWordState],
  );

  // Deep link from the landing page: /word-connect/play?subject=physics
  useEffect(() => {
    if (!initialSubject || autoStarted.current || !subjects.data) return;
    const match = subjects.data.find((s) => s.subjectKey === initialSubject);
    autoStarted.current = true;
    if (match) void startGame(match);
  }, [initialSubject, subjects.data, startGame]);

  // ── leaving ───────────────────────────────────────────────────────────
  const goHome = useCallback(async () => {
    const id = sessionRef.current;
    const wasFinished = finishedRef.current;
    sessionRef.current = null;
    finishedRef.current = true;
    setOverlay(null);
    setSessionId(null);
    setLevel(null);
    setSubject(null);
    resetWordState();
    setCelebration(null);
    if (id && !wasFinished) {
      try {
        await quitWordConnectSession(id);
      } catch {
        /* the server also closes stale games when the next one starts */
      }
    }
    refreshGameData();
  }, [refreshGameData, resetWordState]);

  // ── tapping a letter ──────────────────────────────────────────────────
  const tap = useCallback(
    (letter: string, tile: number, el: HTMLElement) => {
      if (!level || busy || overlay || celebration || usedTiles.has(tile) || guess.length >= wordLen) return;
      unlock();
      const pos = guess.length;
      setGuess((g) => [...g, { letter, tile }]);
      play("tap", pos);
      flyLetter(el, pos, letter, () => setLanded((n) => n + 1));
    },
    [level, busy, overlay, celebration, usedTiles, guess.length, wordLen, unlock, play, flyLetter],
  );

  // Take the last letter back (button, Backspace key, or tapping the last filled slot).
  const canEdit = !!level && !busy && !overlay && !celebration && guess.length > 0 && landed === guess.length;
  const undo = useCallback(() => {
    if (!canEdit) return;
    setGuess((g) => g.slice(0, -1));
    setLanded((n) => Math.max(0, n - 1));
    play("undo");
  }, [canEdit, play]);
  const clearAll = useCallback(() => {
    if (!canEdit) return;
    setGuess([]);
    setLanded(0);
    play("undo");
  }, [canEdit, play]);

  // Physical keyboard: type letters, Backspace takes the last one back.
  useEffect(() => {
    if (!level) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Backspace") {
        if (busy || overlay || celebration || guess.length === 0 || landed !== guess.length) return;
        e.preventDefault();
        undo();
        return;
      }
      if (!/^[a-zA-Z]$/.test(e.key)) return;
      const target = e.key.toUpperCase();
      const idx = level.tiles.findIndex((t, i) => t === target && !usedTiles.has(i));
      if (idx === -1) return;
      const el = rootRef.current?.querySelector<HTMLElement>(`[data-tile="${idx}"]`);
      if (el) tap(target, idx, el);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [level, busy, overlay, celebration, guess.length, landed, usedTiles, tap, play, undo]);

  // ── checking a word once every letter has landed ──────────────────────
  const submitting = useRef(false);
  useEffect(() => {
    if (!level || !sessionId || !activeWord) return;
    if (wordLen === 0 || landed !== wordLen || guess.length !== wordLen || busy || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    const word = guess.map((g) => g.letter).join("");
    const wordIndex = activeWord.index;

    later(async () => {
      let res: WordConnectSubmitResponse;
      try {
        res = await submitWordConnectWord(sessionId, wordIndex, word);
      } catch {
        submitting.current = false;
        if (!alive.current) return;
        setError("Connection problem — your letters were cleared. Try again.");
        resetWordState();
        later(() => setError(null), 3500);
        return;
      }
      if (!alive.current) return;
      handleResult(res, word);
      submitting.current = false;
    }, CHECK_DELAY_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landed, wordLen, guess.length, level, sessionId, activeWord, busy]);

  const showOverlay = useCallback(
    (o: Overlay) => {
      if (o.finished) finishedRef.current = true;
      confetti();
      play(o.finished ? "victory" : o.failed ? "levelFail" : "levelClear");
      setOverlay(o);
      later(() => continueRef.current?.focus(), 100);
    },
    [confetti, play, later],
  );

  function handleResult(res: WordConnectSubmitResponse, word: string) {
    if (res.isCorrect) {
      levelEarned.current += res.earned;
      const len = word.length;
      setCelebration({ wordIndex: level?.activeWordIndex ?? 0, letters: word, kind: "win", progress: 0 });
      play("correct");
      confetti();
      for (let i = 0; i < len; i++) {
        later(() => {
          setCelebration((c) => (c ? { ...c, progress: i + 1 } : c));
          play("tileFlip", i);
        }, i * TILE_STAGGER_MS);
      }
      later(() => {
        play("coin");
        animateCash(res.cash);
      }, len * TILE_STAGGER_MS + 100);

      later(() => {
        setCelebration(null);
        if (!res.levelComplete) {
          if (res.level) setLevel(res.level);
          resetWordState();
          return;
        }
        pendingLevel.current = res.level;
        const earned = levelEarned.current;
        later(
          () =>
            showOverlay({
              failed: false,
              earned,
              finished: res.sessionFinished,
              total: res.cash,
              xp: res.xpEarned,
            }),
          500,
        );
      }, len * TILE_STAGGER_MS + 900);
      return;
    }

    // wrong guess
    setLives(res.lives);
    setShake(true);
    play("wrong");
    later(() => play("lifeLost"), 160);
    later(() => setShake(false), SHAKE_MS);

    if (res.levelComplete && res.revealed) {
      const revealed = res.revealed;
      setCelebration({
        wordIndex: revealed.index,
        letters: revealed.letters,
        kind: "reveal",
        progress: revealed.letters.length,
      });
      pendingLevel.current = res.level;
      const earned = levelEarned.current;
      later(
        () =>
          showOverlay({
            failed: true,
            earned,
            finished: res.sessionFinished,
            total: res.cash,
            xp: res.xpEarned,
          }),
        REVEAL_MS,
      );
      return;
    }

    later(() => {
      if (res.level) setLevel(res.level); // fresh shuffle, like the original
      resetWordState();
    }, WRONG_RESET_MS);
  }

  const onContinue = useCallback(() => {
    if (!overlay) return;
    if (overlay.finished) {
      void goHome();
      return;
    }
    const next = pendingLevel.current;
    pendingLevel.current = null;
    levelEarned.current = 0;
    setOverlay(null);
    setCelebration(null);
    if (next) {
      setLevel(next);
      setLives(next.lives);
      resetWordState();
      play("start");
    }
  }, [overlay, goHome, resetWordState, play]);

  // ── render helpers ────────────────────────────────────────────────────
  const rootStyle = {
    "--tile-size": `${tileSize.size}px`,
    "--tile-gap": `${tileSize.gap}px`,
    "--tile-fs": `${tileSize.fontRem.toFixed(2)}rem`,
  } as CSSProperties;

  const knownLetter = (refs: Array<{ wordIndex: number; pos: number }>): string | null => {
    if (!level) return null;
    for (const ref of refs) {
      const w = level.words[ref.wordIndex];
      if (w?.letters) return w.letters[ref.pos];
    }
    return null;
  };

  const renderBoard = () => {
    if (!grid || !level) return null;
    return grid.cells.map((row, r) => (
      <div className="cw-row" key={r}>
        {row.map((cell, c) => {
          if (!cell) return <div key={c} className="te" />;

          const solved = knownLetter(cell.refs);
          if (solved) {
            return (
              <div key={c} className="tf">
                {solved}
              </div>
            );
          }

          if (celebration) {
            const ref = cell.refs.find((x) => x.wordIndex === celebration.wordIndex);
            if (ref && (celebration.kind === "reveal" || celebration.progress > ref.pos)) {
              return (
                <div key={c} className="tf correct">
                  {celebration.letters[ref.pos]}
                </div>
              );
            }
          }

          const own = cell.refs.find((x) => x.wordIndex === level.activeWordIndex);
          const letter = own && landed > own.pos ? guess[own.pos]?.letter : undefined;
          const active = !!own && !letter;
          return (
            <div
              key={c}
              className={`tb${active ? " active" : ""}${letter ? " has-letter" : ""}${
                shake && own ? " shake-tile" : ""
              }`}
            >
              {letter}
            </div>
          );
        })}
      </div>
    ));
  };

  const inGame = !!level && !!subject;

  // ═════════════════════════ SUBJECT SCREEN ═════════════════════════
  const renderSubjects = () => {
    const status = config.data?.status;
    const closed = status === "maintenance" || status === "disabled";

    if (subjects.isLoading || config.isLoading) {
      return (
        <div className="wc-center">
          <div className="wc-spin" />
          <p>Loading subjects…</p>
        </div>
      );
    }
    if (subjects.isError) {
      return (
        <div className="wc-center">
          <div style={{ fontSize: 42 }}>📡</div>
          <p>We couldn’t load the subjects. Check your connection and try again.</p>
          <button className="wc-retry" onClick={() => void subjects.refetch()}>
            Try again
          </button>
        </div>
      );
    }
    if (closed) {
      return (
        <div className="wc-center">
          <div style={{ fontSize: 42 }}>🛠️</div>
          <p>
            {status === "maintenance"
              ? "Word Connect is down for maintenance. Please check back soon."
              : "Word Connect isn’t available right now."}
          </p>
          <button className="wc-retry" onClick={() => router.push("/dashboard/games")}>
            Back to games
          </button>
        </div>
      );
    }
    if (!subjects.data?.length) {
      return (
        <div className="wc-center">
          <div style={{ fontSize: 42 }}>📚</div>
          <p>No puzzles are available yet. Please check back soon.</p>
        </div>
      );
    }

    return (
      <>
        <div className="g-title">🔤 WORD CONNECT</div>
        <div className="g-sub">Choose your subject — fill the wooden board!</div>
        {config.data && (
          <div className="wc-rules">
            {config.data.levelsPerGame} levels · {config.data.livesPerLevel} hearts each · ₦
            {config.data.baseReward.toLocaleString()} per word
          </div>
        )}
        {error && (
          <div className="wc-rules" role="alert" style={{ color: "#ff9a9a", opacity: 1 }}>
            {error}
          </div>
        )}
        <div className="s-grid">
          {subjects.data.map((s) => (
            <button
              key={s.subjectKey}
              className="s-btn"
              style={{ "--c": s.color, opacity: starting && starting !== s.subjectKey ? 0.5 : 1 } as CSSProperties}
              disabled={!!starting}
              onClick={() => void startGame(s)}
            >
              <span className="s-icon">{s.icon}</span>
              <span className="s-name">{s.subjectName}</span>
              <span className="s-prog">
                {starting === s.subjectKey
                  ? "Starting…"
                  : `${s.puzzlesDiscovered}/${s.puzzleCount} puzzles seen`}
              </span>
              {s.bestScore > 0 && <span className="s-best">Best ₦{s.bestScore.toLocaleString()}</span>}
            </button>
          ))}
        </div>
      </>
    );
  };

  // ═════════════════════════ GAME SCREEN ═════════════════════════
  const renderGame = () => {
    if (!level || !subject) return null;
    const maxLives = level.maxLives;
    return (
      <div className="wc-gs">
        <div className="h-bar">
          <button className="back-btn" onClick={() => void goHome()}>
            ← Back
          </button>
          <div className="h-subject">
            {subject.icon} {subject.name}
          </div>
          <div className="wc-tools">
            {soundAllowed && (
              <button
                className="wc-sound"
                onClick={() => {
                  unlock();
                  toggleMute();
                }}
                aria-label={muted ? "Turn sound on" : "Turn sound off"}
                aria-pressed={!muted}
              >
                {muted ? "🔇" : "🔊"}
              </button>
            )}
            <div className="h-coins" aria-live="polite">
              <span className="h-naira">₦</span>
              <div className="h-amount" style={cashPop ? { animation: "wc-cashPop .5s ease" } : undefined}>
                {cashShown.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        <div className="status-strip">
          <div className="lvl-txt">
            Level {level.levelNumber} / {level.totalLevels}{" "}
            <span className={`wc-diff ${level.difficulty}`}>{level.difficulty}</span>
          </div>
          <div className="lives-row">
            {Array.from({ length: maxLives }, (_, i) => (
              <span key={i} className={`lv${i >= lives ? " lost" : ""}`}>
                ❤
              </span>
            ))}
          </div>
        </div>

        <div className="clue-card">
          <div className="clue-top">
            <div className="clue-bulb">💡</div>
            <div className="clue-heading">Clue</div>
            <div className="clue-word-hint">{wordLen} letters</div>
          </div>
          <div className="clue-body">{activeWord?.clue ?? "…"}</div>
          <div className="clue-letters">
            <div className="clue-len-badge">{wordLen} letters</div>
            <div className="clue-blanks">
              {Array.from({ length: wordLen }, (_, i) => (
                <div key={i} className="clue-dash" />
              ))}
            </div>
          </div>
        </div>

        <div className="board-wrap">
          <div className="board" ref={boardRef}>
            <div className="cw-grid">{renderBoard()}</div>
            <div className="ans-section">
              <div className="ans-lbl">spell the word</div>
              <div className="ans-row">
                {Array.from({ length: wordLen }, (_, i) => {
                  const shown = landed > i ? guess[i]?.letter : undefined;
                  const win = celebration?.kind === "win" && celebration.progress > i;
                  return (
                    <div
                      key={i}
                      data-slot={i}
                      className={`as${shown ? " hl" : ""}${win ? " win" : ""}${shake ? " err" : ""}`}
                      onClick={shown && i === guess.length - 1 ? undo : undefined}
                    >
                      {shown}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="bottom-area">
          <div className="tiles-lbl">
            {error ? error : "tap a circle to place a letter · made a mistake? tap Undo"}
          </div>
          <div className="l-tiles">
            {level.tiles.map((l, i) => (
              <div
                key={`${level.levelNumber}-${level.activeWordIndex}-${i}`}
                data-tile={i}
                className={`lt${usedTiles.has(i) ? " used" : ""}`}
                tabIndex={0}
                role="button"
                aria-label={`Letter ${l}`}
                onClick={(e) => tap(l, i, e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    tap(l, i, e.currentTarget);
                  }
                }}
              >
                {l}
              </div>
            ))}
          </div>
          <div className="wc-edit">
            <button type="button" className="wc-edit-btn" onClick={undo} disabled={!canEdit} aria-label="Undo last letter">
              ⌫ Undo
            </button>
            <button type="button" className="wc-edit-btn" onClick={clearAll} disabled={!canEdit} aria-label="Clear all letters">
              ✕ Clear
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="wc-root" ref={rootRef} style={rootStyle}>
      <div className="wc-app">
        {inGame ? renderGame() : <div className="wc-ss">{renderSubjects()}</div>}
      </div>

      <div className={`lco${overlay ? " show" : ""}`} role="dialog" aria-modal="true" aria-hidden={!overlay}>
        {overlay && (
          <div className="lc-box">
            <div className="lc-emoji">{overlay.finished ? (overlay.failed ? "🎮" : "🏆") : overlay.failed ? "💔" : "🏆"}</div>
            <div className="lc-title">{overlay.failed ? "LEVEL DONE" : "LEVEL CLEAR!"}</div>
            <div className="lc-cash">
              {overlay.earned ? `+₦${overlay.earned.toLocaleString()} earned!` : "No coins this round"}
            </div>
            <div className="lc-msg">
              {overlay.finished
                ? `You finished all levels! Total: ₦${overlay.total.toLocaleString()} 🎉🔥`
                : `Next level unlocked 🔓 Total: ₦${overlay.total.toLocaleString()}`}
            </div>
            {overlay.finished && overlay.xp ? <div className="lc-xp">+{overlay.xp} XP earned</div> : null}
            <button className="lc-btn" ref={continueRef} onClick={onContinue}>
              {overlay.finished ? "Play Again" : "Continue →"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
