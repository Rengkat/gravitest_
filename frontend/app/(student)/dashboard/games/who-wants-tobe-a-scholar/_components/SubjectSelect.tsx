"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { ScholarGameApi } from "../_lib/useScholarGame";
import { ICONS, subjectDisplayName, subjectIconKey } from "../_lib/icons";
import { fmtNaira } from "../_lib/format";
import { enabledLifelines, topPrize } from "../_lib/rules";

const BASE = "/dashboard/games/who-wants-tobe-a-scholar";

export function SubjectSelect({ game }: { game: ScholarGameApi }) {
  const { config, subjects, resumable, phase, loadError, startError } = game;
  const reduce = useReducedMotion();
  const starting = phase !== "select";
  const paused = config?.status === "maintenance";

  const prompt = loadError
    ? loadError
    : paused
      ? "The game is taking a short break"
      : subjects.length === 0
        ? "No subjects are ready for a full game yet. Check back soon!"
        : "Choose your subject to begin";

  return (
    <div className="screen active">
      <div className="select-wrap" style={{ alignItems: "center", justifyContent: "center", padding: "40px 20px", gap: 28 }}>
        <motion.div
          initial={reduce ? false : { opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="logo-title">
            WHO WANTS TO BE
            <br />A SCHOLAR?
          </div>
          <div className="logo-sub">★ Gravitas Educational Games ★</div>
        </motion.div>

        {config && !paused && (
          <div className="rules-strip">
            <span className="rule-chip">{config.questionsPerGame} Questions</span>
            <span className="rule-chip">{fmtNaira(topPrize(config))} Jackpot</span>
            <span className="rule-chip">{config.timePerQuestionSec > 0 ? `${config.timePerQuestionSec}s each` : "No timer"}</span>
            <span className="rule-chip">
              {enabledLifelines(config).length} Lifeline{enabledLifelines(config).length === 1 ? "" : "s"}
            </span>
          </div>
        )}

        {resumable && !paused && (
          <motion.div
            className="resume-card"
            initial={reduce ? false : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <div className="resume-text">
              <div className="resume-title">Game in progress</div>
              <div className="resume-sub">
                {subjectDisplayName(resumable.subject)} · Question {resumable.index + 1} of {resumable.total} ·{" "}
                {fmtNaira(resumable.currentPrize)}
              </div>
            </div>
            <button className="btn-primary" style={{ padding: "11px 26px" }} onClick={game.resumeGame}>
              Resume
            </button>
          </motion.div>
        )}

        <div className="select-prompt">{game.phase === "loading" ? "Loading…" : prompt}</div>
        {startError && <div className="select-error">{startError}</div>}
        {loadError && (
          <button className="btn-secondary" onClick={() => void game.reload()}>
            Try again
          </button>
        )}

        {!paused && (
          <div className="subjects-grid">
            {subjects.map((s, i) => (
              <motion.button
                key={s.subject}
                className="subject-card"
                disabled={starting}
                onClick={() => game.startGame(s.subject)}
                initial={reduce ? false : { opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * Math.min(i, 14), duration: 0.35 }}
              >
                <div className="subject-icon" dangerouslySetInnerHTML={{ __html: ICONS[subjectIconKey(s.subject)] }} />
                <div className="subject-name">{subjectDisplayName(s.subject)}</div>
                <div className="subject-meta">
                  {config?.questionsPerGame ?? ""} Questions{config ? ` · ${fmtNaira(topPrize(config))}` : ""}
                </div>
              </motion.button>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 22, flexWrap: "wrap", justifyContent: "center" }}>
          {config && (
            <button className="link-btn" onClick={() => game.setHowtoOpen(true)}>
              How to play
            </button>
          )}
          {config?.leaderboardEnabled && (
            <Link className="link-btn" href={`${BASE}/leaderboard`}>
              Leaderboard
            </Link>
          )}
          <Link className="link-btn" href={`${BASE}/history`}>
            My games
          </Link>
        </div>
      </div>
    </div>
  );
}
