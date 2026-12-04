"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { KoiGameApi } from "../_lib/useKoiGame";
import { ART, CLUE_ICONS } from "../_lib/art";

const BASE = "/dashboard/games/madam-koi-koi";
const LETTERS = "ABCDEFGH";

const Svg = ({ html }: { html: string }) => <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html }} />;
const fmt = (n: number) => n.toLocaleString("en-NG");

// ── Menu (the prototype's intro screen) ──────────────────────────────────────
export function MenuScreen({ game }: { game: KoiGameApi }) {
  const { config, stats, resumable, phase, loadError, startError } = game;
  const reduce = useReducedMotion();
  const paused = config?.status === "maintenance";
  const starting = phase === "starting";
  const clueTypes = config ? Object.keys(config.clueLabels).length : 0;

  return (
    <div id="screen-intro" className="screen active">
      <div className="intro-content">
        <div className="intro-badge">
          <Svg html={ART.badge} />
          {config?.badge ?? "\u00A0"}
        </div>

        <motion.div
          className="karmen-svg-wrap"
          initial={reduce ? false : { opacity: 0, scale: 0.85, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <Svg html={ART.madam} />
        </motion.div>

        <h1 className="intro-title">{config?.title ?? "Loading\u2026"}</h1>
        <div className="intro-subtitle">{config?.subtitle}</div>
        {config?.tagline && <div className="intro-tagline">&ldquo;{config.tagline}&rdquo;</div>}

        {config && (
          <div className="stats-bar">
            <div className="stat-pill">
              <Svg html={ART.statStates} />
              {config.gameLength} States Per Case
            </div>
            <div className="stat-pill">
              <Svg html={ART.statClues} />
              {clueTypes} Clue Types
            </div>
            <div className="stat-pill">
              <Svg html={ART.statDaily} />
              {config.timerSeconds}s Per Clue
            </div>
          </div>
        )}

        {/* Who is playing comes from the account: nobody is asked for a name. */}
        {config && (
          <div className="name-input-wrap">
            <label>Lead Detective</label>
            <div style={{ fontFamily: "var(--font-display)", fontSize: "1.8rem", letterSpacing: 2, color: "var(--gold)" }}>
              {config.player.displayName}
            </div>
          </div>
        )}

        {resumable && !paused && (
          <div className="resume-card">
            <div style={{ textAlign: "left", fontSize: ".85rem" }}>
              <strong style={{ color: "var(--gold)" }}>Investigation in progress</strong>
              <br />
              Case {resumable.index + 1} of {resumable.total} &middot; {fmt(resumable.state.score)} pts
            </div>
            <button className="btn-primary" style={{ padding: ".6rem 1.6rem" }} onClick={() => void game.resumeGame()}>
              Resume
            </button>
          </div>
        )}

        {paused ? (
          <div className="koi-notice">
            <strong>{config?.title}</strong> is taking a short break. Check back soon!
          </div>
        ) : config && !config.ready ? (
          <div className="koi-notice">{config.notReadyReason ?? "The case files aren't ready yet."}</div>
        ) : (
          <div className="intro-buttons">
            <button className="btn-primary" disabled={!config || starting} onClick={() => void game.startGame()}>
              <Svg html={ART.btnBegin} />
              {starting ? "Opening case file\u2026" : resumable ? "Start New Investigation" : "Begin Investigation"}
            </button>
            <button className="btn-secondary" disabled={!config} onClick={() => game.setHowtoOpen(true)}>
              <Svg html={ART.btnHowTo} />
              How to Play
            </button>
          </div>
        )}

        {(startError || loadError) && <div className="koi-error">{startError ?? loadError}</div>}
        {loadError && (
          <button className="btn-secondary" style={{ marginTop: ".8rem" }} onClick={() => void game.reload()}>
            Try again
          </button>
        )}

        {stats && stats.gamesPlayed > 0 && (
          <div className="highscores-preview">
            <h4>Your Record</h4>
            <div className="hs-row">
              <span>Best score</span>
              <span className="hs-score">{fmt(stats.highScore)}</span>
            </div>
            <div className="hs-row">
              <span>Investigations</span>
              <span>
                {stats.gamesPlayed} ({stats.gamesWon} solved)
              </span>
            </div>
          </div>
        )}

        <div className="intro-links">
          {config?.leaderboardEnabled && (
            <Link className="koi-link" href={`${BASE}/leaderboard`}>
              Leaderboard
            </Link>
          )}
          <Link className="koi-link" href={`${BASE}/history`}>
            My Cases
          </Link>
        </div>
      </div>
    </div>
  );
}

// ── Game board ───────────────────────────────────────────────────────────────
export function GameScreen({ game }: { game: KoiGameApi }) {
  const { view, config, answered, revealed, chosenKey, timeLeft } = game;
  const reduce = useReducedMotion();
  if (!view || !config) return null;

  const isFinal = view.kind === "final";
  const st = view.state;
  const limit = isFinal ? view.seconds : view.timerSeconds;
  const left = timeLeft ?? limit;
  const danger = left <= 5 && !isFinal;
  const correctKey = revealed?.correct?.key ?? null;

  const choiceClass = (key: string) => {
    const c = ["choice-btn"];
    if (answered) c.push("disabled");
    if (answered && correctKey && key === correctKey) c.push("correct");
    else if (answered && chosenKey === key && correctKey && key !== correctKey) c.push("wrong");
    return c.join(" ");
  };

  return (
    <div id="screen-game" className="screen active">
      <div className="top-bar">
        <div className="player-tag">
          <Svg html={ART.player} />
          <span id="display-name">{config.player.displayName}</span>
        </div>
        <div className="top-stat">
          <div className="top-stat-label">Case</div>
          <div className="top-stat-value case-count">
            {view.index + 1}/{view.total}
          </div>
        </div>
        <div className="top-stat">
          <div className="top-stat-label">Score</div>
          <motion.div
            key={st.score}
            className="top-stat-value gold"
            initial={reduce ? false : { scale: 1.25 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 16 }}
          >
            {fmt(st.score)}
          </motion.div>
        </div>
        <div className="top-stat">
          <div className="top-stat-label">Streak</div>
          <div className="top-stat-value orange">
            {st.streak > 0 ? (
              <>
                {st.streak} <Svg html={ART.boltSmall} />
              </>
            ) : (
              "0"
            )}
          </div>
        </div>
        <div className="top-stat">
          <div className="top-stat-label">{isFinal ? "Chase" : "Timer"}</div>
          <div className="top-stat-value" style={{ color: danger ? "#c0392b" : undefined }}>
            {left}
          </div>
        </div>
        <div className="top-stat">
          <div className="top-stat-label">Leads</div>
          <div className="leads-display">
            {Array.from({ length: config.startLeads }, (_, i) => (
              <div key={i} className={`lead-dot${i >= st.leads ? " lost" : ""}`} />
            ))}
          </div>
        </div>
      </div>

      <div className="timer-bar-wrap">
        <div className={`timer-bar-fill${danger ? " danger" : ""}`} style={{ width: `${Math.max(0, Math.min(100, (left / limit) * 100))}%` }} />
      </div>

      <div className="case-file-strip">
        {config.artifacts.map((a, i) => {
          const got = st.unlockedArtifacts.includes(i);
          return (
            <motion.div
              key={i}
              className={`artifact-chip ${got ? "recovered" : "locked"}`}
              animate={got && !reduce ? { scale: [1, 1.25, 1] } : { scale: 1 }}
              transition={{ duration: 0.5 }}
            >
              {got ? (
                <>
                  {a.iconSvg && <Svg html={a.iconSvg} />} {a.name}
                </>
              ) : (
                <Svg html={ART.lock} />
              )}
            </motion.div>
          );
        })}
      </div>

      <AnimatePresence>
        {game.streakBanner && (
          <motion.div
            key={game.streakBanner.key}
            className="streak-banner show"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <Svg html={ART.streakL} />
            {game.streakBanner.text}
            <Svg html={ART.streakR} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* The clue swaps with a short slide, so each new case feels like a fresh file. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${view.kind}-${view.index}-${view.kind === "final" ? view.clueIndex : 0}`}
          className="clue-panel"
          style={{ flex: 1, minHeight: 0 }}
          initial={reduce ? false : { opacity: 0, x: 28 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? undefined : { opacity: 0, x: -20 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
        >
          {view.kind === "final" && (
            <>
              <div className="rapid-fire-header">
                <h3>
                  <Svg html={ART.bolt} /> FINAL CHASE! <Svg html={ART.bolt} />
                </h3>
                <p>
                  Answer {view.clues} rapid-fire clues in {view.seconds} seconds to arrest {config.characterName}!
                </p>
              </div>
              <div className="rapid-counter">{left}</div>
            </>
          )}

          <div className="witness-box">
            {view.kind === "final" ? (
              <div style={{ flexShrink: 0 }}>
                <Svg html={ART.finalWitness} />
              </div>
            ) : (
              <div className="witness-avatar-wrap">
                <Svg html={view.witness?.avatarSvg ?? ART.witnessDefault} />
              </div>
            )}
            <div className="witness-text-wrap">
              <div className="witness-intro">
                {view.kind === "final" ? "Final Location Identified" : view.witness ? `${view.witness.label} reports...` : "Witness Report"}
              </div>
              <div className="clue-type-badge">
                <Svg html={CLUE_ICONS[view.clueField] ?? ""} />{" "}
                {view.kind === "final" ? `Clue ${view.clueIndex + 1} of ${view.clues} \u2014 ${view.clueLabel}` : view.clueLabel}
              </div>
              <div className="clue-text" dangerouslySetInnerHTML={{ __html: `&ldquo;${view.clueText}&rdquo;` }} />
            </div>
          </div>

          <div className={`hint-box${game.hintHtml ? " show" : ""}`}>
            {game.hintHtml && (
              <>
                <Svg html={ART.hint} /> <strong>Hint:</strong>{" "}
                <span dangerouslySetInnerHTML={{ __html: `&ldquo;${game.hintHtml}&rdquo;` }} />
              </>
            )}
          </div>

          <div className="choices-grid">
            {view.choices.map((c, i) => (
              <motion.button
                key={c.key}
                className={choiceClass(c.key)}
                disabled={answered}
                onClick={() => game.pick(c.key)}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: reduce ? 0 : 0.07 * i, duration: 0.25 }}
                whileTap={answered ? undefined : { scale: 0.97 }}
              >
                <span className="choice-letter">{LETTERS[i]}</span> {c.name}
              </motion.button>
            ))}
          </div>

          <div className="action-row">
            <button className="btn-hint" disabled={answered || (st.hintsLeft <= 0 && !view.hinted)} onClick={() => void game.revealHint()}>
              <Svg html={ART.hint} />
              Hint <span>({st.hintsLeft})</span>
            </button>
            {view.kind === "round" && (
              <>
                <button className="btn-peek-map" disabled={answered} onClick={game.peekMap}>
                  {"\uD83D\uDDFA\uFE0F"} View Map
                </button>
                {view.interrogationReady && (
                  <button className="btn-interrogate" style={{ display: "flex" }} disabled={answered} onClick={() => void game.openInterrogation()}>
                    <Svg html={ART.interrogate} />
                    Interrogate
                  </button>
                )}
                <button className="btn-skip" disabled={answered} onClick={() => void game.skip()}>
                  <Svg html={ART.skip} />
                  Skip
                </button>
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ── End screen ───────────────────────────────────────────────────────────────
export function EndScreen({ game }: { game: KoiGameApi }) {
  const { end, config } = game;
  const reduce = useReducedMotion();
  if (!end || !config) return null;
  const mins = Math.floor(end.durationSec / 60);
  const secs = end.durationSec % 60;
  const first = config.player.firstName;
  const title = end.won ? "CASE CLOSED!" : end.reason === "walked_away" ? "CASE ADJOURNED" : "CASE GONE COLD";

  return (
    <div id="screen-end" className="screen active">
      <div className="end-content">
        <motion.div
          className="end-mugshot"
          initial={reduce ? false : { scale: 0.3, rotate: -15, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 12 }}
        >
          <Svg html={end.won ? ART.mugWin : ART.mugLose} />
        </motion.div>
        <div className={`end-title ${end.won ? "win" : "lose"}`}>{title}</div>
        <div className="end-score">{fmt(end.score)} pts</div>
        <div className="end-detail">
          {end.won ? <>You arrested {config.characterName}!</> : end.reason === "walked_away" ? <>You walked away from the case.</> : <>{config.characterName} escaped...</>}
          <br />
          States tracked: {end.statesCracked}/{end.statesTotal}
          <br />
          {end.won ? (
            <>
              Time: {mins}m {secs}s
              <br />
              Leads remaining: {end.leads}/{end.startLeads}
            </>
          ) : (
            <>
              Score: {fmt(end.score)} pts
              <br />
              Better luck next time, Detective {first}!
            </>
          )}
          <br />
          <span style={{ opacity: 0.6 }}>+{end.xpEarned} XP</span>
        </div>

        <div className="achievements-row">
          {end.achievements.map((a, i) => (
            <motion.div
              key={a.key}
              className="achievement-chip"
              title={a.description}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + i * 0.15 }}
            >
              <Svg html={ART.star} /> {a.name}
            </motion.div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: ".7rem", alignItems: "center" }}>
          <button className="btn-primary" onClick={game.newInvestigation}>
            <Svg html={ART.btnNew} />
            New Investigation
          </button>
          <button className="btn-secondary" onClick={game.backToMenu}>
            <Svg html={ART.btnMenu} />
            Main Menu
          </button>
        </div>
        <div className="end-links">
          <Link className="koi-link" href={`${BASE}/history`}>
            Case summary
          </Link>
          {config.leaderboardEnabled && (
            <Link className="koi-link" href={`${BASE}/leaderboard`}>
              Leaderboard
            </Link>
          )}
          <Link className="koi-link" href="/dashboard/games">
            All games
          </Link>
        </div>
      </div>
    </div>
  );
}
