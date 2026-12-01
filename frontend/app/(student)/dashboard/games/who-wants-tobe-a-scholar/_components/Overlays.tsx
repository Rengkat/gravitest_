"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ScholarConfig } from "@/lib/api/games";
import type { GameResult, ScholarGameApi } from "../_lib/useScholarGame";
import { ICONS, subjectIconKey, subjectDisplayName } from "../_lib/icons";
import { fmtNaira } from "../_lib/format";
import { describeRules, topPrize } from "../_lib/rules";
import MathText from "@/Components/content/MathText";
import { AnimatedNumber } from "./AnimatedNumber";

const BASE = "/dashboard/games/who-wants-tobe-a-scholar";

// ── Intro ("Let's play") ──────────────────────────────────────────────────────
export function IntroOverlay({ subject, config }: { subject: string; config: ScholarConfig | null }) {
  const [count, setCount] = useState(3);
  useEffect(() => {
    const t1 = setTimeout(() => setCount(2), 1000);
    const t2 = setTimeout(() => setCount(1), 2000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  return (
    <motion.div
      className="intro-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <motion.div
        className="intro-icon"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 180, damping: 14 }}
        dangerouslySetInnerHTML={{ __html: ICONS[subjectIconKey(subject)] }}
      />
      <div className="intro-subject">{subjectDisplayName(subject)}</div>
      <motion.div
        className="intro-title"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.25, duration: 0.5 }}
      >
        Let&apos;s Play!
      </motion.div>
      {config && (
        <motion.div className="intro-prize" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
          for {fmtNaira(topPrize(config))}
        </motion.div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={count}
          className="intro-count"
          initial={{ scale: 1.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={{ duration: 0.28 }}
        >
          {count}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}

// ── Modal shell ───────────────────────────────────────────────────────────────
function ModalShell({
  title,
  children,
  onBackdrop,
  wide,
}: {
  title: string;
  children: React.ReactNode;
  onBackdrop?: () => void;
  wide?: boolean;
}) {
  return (
    <motion.div
      className="modal-bg"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onBackdrop?.();
      }}
    >
      <motion.div
        className={`modal-card ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ scale: 0.85, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.92, y: 12, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 26 }}
      >
        <div className="modal-title">{title}</div>
        {children}
      </motion.div>
    </motion.div>
  );
}

// ── Phone a Friend / Ask the Audience ─────────────────────────────────────────
export function LifelineModal({ game }: { game: ScholarGameApi }) {
  const { modal, view, timeLeft } = game;
  if (!modal || !view) return null;
  const optionText = (label?: string) => view.question.options.find((o) => o.label === label)?.text ?? "";

  const clock = timeLeft !== null && (
    <div className="rule-chip" style={{ display: "inline-block", marginBottom: 14 }}>
      {"\u23F1"} {timeLeft}s left
    </div>
  );

  if (modal.kind === "phone") {
    const calling = modal.step === "calling";
    return (
      <ModalShell title="PHONE A FRIEND">
        <div className="modal-body">
          <div className={`phone-avatar ${calling ? "ringing" : ""}`} dangerouslySetInnerHTML={{ __html: ICONS.phone.replace(/width="22" height="22"/, 'width="34" height="34"') }} />
          {calling ? (
            <p>
              Calling your friend<span className="loading-dots" />
            </p>
          ) : (
            <motion.div className="phone-bubble" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              {typeof modal.confidence === "number" && modal.confidence >= 75 ? "Oh, I know this one! " : "Hmm, let me think… "}
              I&apos;m about <b>{modal.confidence}%</b> sure it&apos;s <b>{modal.label}</b>
              {optionText(modal.label) ? (
                <>
                  {" "}
                  — <MathText text={optionText(modal.label)} />
                </>
              ) : null}
              .
            </motion.div>
          )}
        </div>
        {!calling && (
          <>
            {clock}
            <div>
              <button className="modal-close" onClick={game.closeModal}>
                Thanks!
              </button>
            </div>
          </>
        )}
      </ModalShell>
    );
  }

  const voting = modal.step === "voting";
  const labels = view.question.options.map((o) => o.label);
  const poll = modal.poll ?? {};
  const top = Math.max(0, ...labels.map((l) => poll[l] ?? 0));
  return (
    <ModalShell title="ASK THE AUDIENCE">
      <div className="modal-body">
        {voting ? (
          <p>
            The audience is voting<span className="loading-dots" />
          </p>
        ) : (
          labels.map((l, i) => {
            const pct = poll[l] ?? 0;
            return (
              <div className="aud-row" key={l}>
                <span className="aud-lbl">{l}</span>
                <div className="aud-track">
                  <motion.div
                    className="aud-fill"
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ delay: 0.15 * i, duration: 0.8, ease: "easeOut" }}
                    style={{
                      background:
                        pct === top && pct > 0
                          ? "linear-gradient(90deg,#FFA500,#FFD700)"
                          : "linear-gradient(90deg,#1E46C8,#3B6BFF)",
                    }}
                  />
                </div>
                <span className="aud-pct">{pct}%</span>
              </div>
            );
          })
        )}
      </div>
      {!voting && (
        <>
          {clock}
          <div>
            <button className="modal-close" onClick={game.closeModal}>
              Got it
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}

// ── Walk away? ────────────────────────────────────────────────────────────────
export function QuitModal({ game }: { game: ScholarGameApi }) {
  const { view } = game;
  if (!view) return null;
  const takes = view.config.walkAwayPays === "guaranteed" ? view.guaranteedPrize : view.currentPrize;
  return (
    <ModalShell title="WALK AWAY?" onBackdrop={game.cancelQuit}>
      <div className="modal-body">
        <p style={{ fontSize: 15, color: "rgba(255,255,255,0.82)", lineHeight: 1.6 }}>
          Walk away now and take {fmtNaira(takes)}?
        </p>
        {game.timeLeft !== null && (
          <p style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", marginTop: 10 }}>
            The clock keeps running: {game.timeLeft}s left on this question.
          </p>
        )}
      </div>
      <div className="modal-actions">
        <button className="btn-secondary" style={{ flex: 1 }} onClick={game.cancelQuit}>
          Keep Playing
        </button>
        <button className="modal-close" style={{ flex: 1, margin: 0 }} onClick={game.confirmQuit}>
          Walk Away
        </button>
      </div>
    </ModalShell>
  );
}

// ── How to play ───────────────────────────────────────────────────────────────
export function HowToModal({ config, onClose }: { config: ScholarConfig; onClose: () => void }) {
  return (
    <ModalShell title="HOW TO PLAY" onBackdrop={onClose} wide>
      <div className="modal-body">
        <ul className="howto-list">
          {describeRules(config).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
      <button className="modal-close" onClick={onClose}>
        Got it
      </button>
    </ModalShell>
  );
}

// ── Result ────────────────────────────────────────────────────────────────────
function resultCopy(r: GameResult): { title: string; reason: string; message: string } {
  if (r.won) {
    return {
      title: "Congratulations!",
      reason: "Jackpot!",
      message: `Outstanding! You answered all ${r.total} questions correctly and claimed the full jackpot!`,
    };
  }
  if (r.reason === "walked_away") {
    return {
      title: r.prize > 0 ? "Well Played" : "Better Luck Next Time",
      reason: "You walked away",
      message: r.prize > 0 ? `You walk away with ${fmtNaira(r.prize)}.` : "You walked away with nothing this time. Every game makes you sharper.",
    };
  }
  const reason = r.reason === "timeout" ? "Time ran out" : "Wrong answer";
  return {
    title: r.prize > 0 ? "Well Played" : "Better Luck Next Time",
    reason,
    message:
      r.prize > 0
        ? `You walk away with ${fmtNaira(r.prize)}. Your guaranteed milestone protected you.`
        : "You didn't reach a milestone this time, so there's no prize. Try again!",
  };
}

export function ResultOverlay({ game }: { game: ScholarGameApi }) {
  const { result, stats } = game;
  const reduce = useReducedMotion();
  if (!result) return null;
  const copy = resultCopy(result);
  return (
    <motion.div
      className="result-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <div className="result-reason">{copy.reason}</div>
      <motion.div
        initial={reduce ? false : { scale: 0.3, rotate: -12, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 12, delay: 0.1 }}
        dangerouslySetInnerHTML={{ __html: ICONS[result.won ? "trophy" : "warn"] }}
      />
      <div className="result-title">{copy.title}</div>
      <div className="result-amount">
        <AnimatedNumber value={result.prize} from={0} duration={1.2} format={fmtNaira} />
      </div>
      <motion.div
        className="result-stats"
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <div className="stat">
          <div className="stat-val">
            {result.correctCount}/{result.total}
          </div>
          <div className="stat-lbl">Correct</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmtNaira(Math.max(stats?.highestScore ?? 0, result.prize))}</div>
          <div className="stat-lbl">Best Score</div>
        </div>
        <div className="stat">
          <div className="stat-val">+{result.xpEarned}</div>
          <div className="stat-lbl">XP</div>
        </div>
      </motion.div>
      <div className="result-msg">{copy.message}</div>
      <div className="result-actions">
        <button className="btn-primary" onClick={() => game.playAgain(result.subject)}>
          Play Again
        </button>
        <button className="btn-secondary" onClick={game.backToSelect}>
          Change Subject
        </button>
      </div>
      <div className="result-links">
        <Link className="link-btn" href={`${BASE}/history/${result.sessionId}`}>
          Game summary
        </Link>
        {game.config?.leaderboardEnabled && (
          <Link className="link-btn" href={`${BASE}/leaderboard`}>
            Leaderboard
          </Link>
        )}
        <Link className="link-btn" href="/dashboard/games">
          All games
        </Link>
      </div>
    </motion.div>
  );
}

// ── Effects ───────────────────────────────────────────────────────────────────
export function Effects({ game }: { game: ScholarGameApi }) {
  const { moneyFly, milestone, confetti } = game;
  return (
    <>
      <AnimatePresence>
        {milestone && (
          <motion.div
            key={milestone.key}
            className="milestone-banner"
            initial={{ opacity: 0, y: -30, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
          >
            <div className="mb-top">Milestone secured</div>
            <div className="mb-amt">{fmtNaira(milestone.amount)}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {moneyFly && (
        <div key={moneyFly.key} className="money-fly" style={{ left: "calc(50% - 60px)", top: "42%" }}>
          {fmtNaira(moneyFly.amount)}
        </div>
      )}

      {confetti.map((c) => (
        <div
          key={c.id}
          className="confetti"
          style={{
            left: `${c.left}%`,
            top: "-12px",
            width: c.size,
            height: c.size,
            background: c.color,
            borderRadius: c.radius,
            animationDuration: `${c.duration}s`,
            animationDelay: `${c.delay}s`,
          }}
        />
      ))}
    </>
  );
}
