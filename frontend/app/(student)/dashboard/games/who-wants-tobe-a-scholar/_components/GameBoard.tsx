"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import MathText from "@/Components/content/MathText";
import QuestionImage from "@/Components/content/QuestionImage";
import type { ScholarGameApi } from "../_lib/useScholarGame";
import { ICONS, subjectDisplayName } from "../_lib/icons";
import { fmtNaira } from "../_lib/format";
import { LIFELINE_META, LIFELINE_ORDER } from "../_lib/rules";
import { AnimatedNumber } from "./AnimatedNumber";

const CIRCUMFERENCE = 251.3;

export function GameBoard({ game }: { game: ScholarGameApi }) {
  const { view, phase, optionStates, timeLeft } = game;
  const reduceMotion = useReducedMotion();
  if (!view) return null;

  const { config } = view;
  const locked = phase !== "question" || game.busyLifeline;
  const nextPrize = config.prizeLadder[view.index];
  const limit = view.timePerQuestionSec;
  const timed = limit > 0 && timeLeft !== null;

  // Thresholds scale with the admin's time limit (the prototype hard-coded 10s / 20s of 60s).
  const danger = timed && timeLeft <= Math.max(5, limit / 6);
  const warn = timed && timeLeft <= Math.max(10, limit / 3);
  const timerColor = danger ? "#FF4444" : warn ? "#FFA500" : "#FFD700";

  return (
    <div className="screen active">
      <div className="game-header">
        <button className="btn-quit" onClick={game.requestQuit} disabled={phase !== "question"}>
          Quit
        </button>
        <div className="header-center">
          <div className="header-subject">{subjectDisplayName(view.subject).toUpperCase()}</div>
          <div className="header-title">Who Wants to Be a Scholar?</div>
        </div>
        <div className="header-badge">
          <AnimatedNumber value={view.currentPrize} format={fmtNaira} />
        </div>
      </div>

      <div className="game-main">
        <div className="question-col">
          <div className="prize-banner">
            <div>
              <div className="prize-label">Current Prize</div>
              <div className="prize-value">
                <AnimatedNumber value={view.currentPrize} format={fmtNaira} />
              </div>
            </div>
            <div className="prize-next">
              Next
              <br />
              <span>{fmtNaira(nextPrize)}</span>
            </div>
          </div>

          <div className="controls-row">
            <div className="lifelines">
              {LIFELINE_ORDER.filter((id) => config.lifelines[id]).map((id) => {
                const used = !!view.lifelinesUsed[id];
                return (
                  <motion.button
                    key={id}
                    className={`lifeline-btn ${used ? "used" : ""}`}
                    onClick={() => game.activateLifeline(id)}
                    title={LIFELINE_META[id].name}
                    aria-label={`${LIFELINE_META[id].name}${used ? " (used)" : ""}`}
                    disabled={used || locked}
                    whileTap={used || locked ? undefined : { scale: 0.92 }}
                  >
                    <span className="ll-icon" dangerouslySetInnerHTML={{ __html: ICONS[id] }} />
                    <span className="ll-label">{LIFELINE_META[id].label}</span>
                  </motion.button>
                );
              })}
            </div>

            <div className="timer-wrap" role="timer" aria-live="off" aria-label={timed ? `${timeLeft} seconds left` : "No time limit"}>
              <svg viewBox="0 0 90 90" width="80" height="80">
                <circle cx="45" cy="45" r="40" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="7" />
                <circle
                  cx="45"
                  cy="45"
                  r="40"
                  fill="none"
                  stroke={timerColor}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={CIRCUMFERENCE}
                  strokeDashoffset={timed ? CIRCUMFERENCE * (1 - timeLeft / limit) : 0}
                  style={{
                    transformOrigin: "center",
                    transform: "rotate(-90deg)",
                    transition: "stroke-dashoffset 1s linear, stroke .5s",
                  }}
                />
              </svg>
              <div className="timer-inner">
                <motion.span
                  key={danger && timed ? timeLeft : "steady"}
                  className={`timer-num ${timed ? "" : "untimed"}`}
                  style={{ color: timerColor }}
                  initial={danger && !reduceMotion ? { scale: 1.35 } : false}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 18 }}
                >
                  {timed ? timeLeft : "\u221E"}
                </motion.span>
              </div>
            </div>
          </div>

          {/* Question + options swap together, so Skip and "next question" both transition cleanly. */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${view.question.id}-${game.swapKey}`}
              style={{ display: "flex", flexDirection: "column", gap: 18 }}
              initial={reduceMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -16 }}
              transition={{ duration: 0.32, ease: "easeOut" }}
            >
              <div className={`question-box${view.question.imageUrl ? " has-media" : ""}`}>
                <div className="q-num">
                  Question {view.index + 1} of {view.total}
                </div>
                {view.question.passage && (view.question.passage.passageText || view.question.passage.passageImageUrl) && (
                  <div className="q-passage">
                    {view.question.passage.title && <div className="q-passage-title">{view.question.passage.title}</div>}
                    {view.question.passage.instructions && (
                      <MathText as="p" text={view.question.passage.instructions} className="block" />
                    )}
                    {view.question.passage.passageText && <MathText as="p" text={view.question.passage.passageText} className="block" />}
                    {view.question.passage.passageImageUrl && (
                      <div className="q-media">
                        <QuestionImage src={view.question.passage.passageImageUrl} alt={view.question.passage.title || "Passage"} />
                      </div>
                    )}
                  </div>
                )}
                <MathText as="div" text={view.question.text} className="q-text" />
                {view.question.imageUrl && (
                  <div className="q-media">
                    <QuestionImage src={view.question.imageUrl} alt="Question" />
                  </div>
                )}
              </div>

              <div className="options-grid" role="group" aria-label="Answer options">
                {view.question.options.map((opt, i) => {
                  const state = optionStates[opt.label] ?? "";
                  const classes = ["option-btn"];
                  if (state) classes.push(state);
                  if (state === "dimmed") classes.push("locked");
                  const unavailable = state === "dimmed";
                  return (
                    <motion.button
                      key={opt.label}
                      className={classes.join(" ")}
                      onClick={() => game.pick(opt.label)}
                      disabled={locked || unavailable}
                      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                      animate={{ opacity: unavailable ? 0.28 : 1, y: 0 }}
                      transition={{ delay: reduceMotion ? 0 : 0.08 * i, duration: 0.28 }}
                    >
                      <span className="opt-label">{opt.label}</span>
                      <span className="opt-text">
                        <MathText text={opt.text} />
                        {opt.imageUrl && (
                          <span style={{ display: "block", marginTop: 6 }}>
                            <QuestionImage src={opt.imageUrl} alt={`Option ${opt.label}`} size="option" />
                          </span>
                        )}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <PrizeLadder
          ladder={config.prizeLadder}
          milestones={config.milestoneIndexes}
          currentIndex={view.index}
        />
      </div>
    </div>
  );
}

function PrizeLadder({ ladder, milestones, currentIndex }: { ladder: number[]; milestones: number[]; currentIndex: number }) {
  const ref = useRef<HTMLDivElement>(null);

  // Keep the active rung in view inside the ladder's own scroller (never scrolls the page).
  useEffect(() => {
    const box = ref.current;
    const row = box?.querySelector<HTMLElement>(".ladder-row.active");
    if (!box || !row) return;
    const horizontal = box.scrollWidth > box.clientWidth && box.scrollHeight <= box.clientHeight + 2;
    if (horizontal) {
      box.scrollTo({ left: row.offsetLeft - box.clientWidth / 2 + row.clientWidth / 2, behavior: "smooth" });
    } else {
      box.scrollTo({ top: row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2, behavior: "smooth" });
    }
  }, [currentIndex]);

  return (
    <div className="prize-ladder" ref={ref}>
      <div className="ladder-title">Prize Ladder</div>
      <div className="ladder-inner">
        {Array.from({ length: ladder.length }, (_, i) => ladder.length - 1 - i).map((i) => {
          const classes = ["ladder-row"];
          if (milestones.includes(i)) classes.push("milestone");
          if (i < currentIndex) classes.push("won");
          if (i === currentIndex) classes.push("active");
          return (
            <motion.div
              className={classes.join(" ")}
              key={i}
              animate={i === currentIndex ? { scale: [1, 1.06, 1.02] } : { scale: 1 }}
              transition={{ duration: 0.5 }}
            >
              <div className="l-dot" />
              <span className="l-num">{i + 1}</span>
              <span className="l-amt">{fmtNaira(ladder[i])}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
