"use client";

import { motion } from "framer-motion";
import type { KoiGameApi } from "../_lib/useKoiGame";
import { ART } from "../_lib/art";
import { NigeriaMap } from "./NigeriaMap";

const Svg = ({ html }: { html: string }) => <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html }} />;

// Zone legend swatches: the same colours the prototype's CSS uses for each zone's fill.
const ZONE_SWATCH: Record<string, string> = {
  nw: "#1a2e08",
  ne: "#0d200a",
  nc: "#1a3d0d",
  sw: "#0d2e2e",
  se: "#0a221a",
  ss: "#0a1520",
};

// ── Map card: new sighting / peek / reveal ──────────────────────────────────
export function MapModal({ game }: { game: KoiGameApi }) {
  const { mapModal, view, map, config, revealed, chosenKey, answered } = game;
  const show = !!mapModal && !!view && !!map;
  const mode = mapModal?.mode ?? "intro";
  const sub =
    mode === "intro" && view && config
      ? `Reports place <strong>${escapeHtml(config.characterName)}</strong> somewhere in the <strong>${escapeHtml(view.zoneName)}</strong>. Study the zone, then go question the witness.`
      : mode === "peek"
        ? "Tap a glowing state to answer directly, or close to keep thinking."
        : mapModal?.fact
          ? `This was <strong>${escapeHtml(mapModal.fact.name)}</strong>.`
          : "";

  return (
    <div className={`modal-overlay${show ? " show" : ""}`} aria-hidden={!show}>
      {show && view && map && mapModal && (
        <motion.div
          className={`modal-box map-modal-box${mode === "reveal" ? " reveal" : ""}`}
          onPointerDown={game.holdModal}
          onWheel={game.holdModal}
          onTouchMove={game.holdModal}
          initial={{ scale: 0.9, y: 20, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 26 }}
          role="dialog"
          aria-modal="true"
          aria-label="Case map"
        >
          <div className="map-modal-progress">
            State {view.index + 1} of {view.total}
          </div>
          <div className={`map-modal-title${mapModal.wrong ? " wrong" : ""}`}>{mapModal.title}</div>
          <div className="map-modal-sub" dangerouslySetInnerHTML={{ __html: sub }} />
          <div className="map-modal-body">
          <NigeriaMap
            map={map}
            view={view}
            visited={view.state.visited}
            mode={mode}
            correctKey={mapModal.fact?.key ?? revealed?.correct?.key ?? null}
            chosenKey={chosenKey}
            canPick={!answered && mode !== "reveal"}
            onPick={(key) => game.pick(key)}
          />
          {mode !== "reveal" && (
            <div className="zone-legend">
              {Object.keys(map.zoneNames).map((z) => (
                <div className="zone-dot" key={z}>
                  <div className="zone-dot-circle" style={{ background: ZONE_SWATCH[z] ?? "#0a1520" }} />
                  {z.toUpperCase()}
                </div>
              ))}
            </div>
          )}
          {mapModal.fact && (
            <div className="fact-card show">
              <strong>
                {mapModal.fact.name} &mdash; {mapModal.fact.capital}
              </strong>
              <div className="fact-grid">
                <div className="fact-item">
                  <div className="fact-label">Slogan</div>
                  <div className="fact-val">{mapModal.fact.slogan}</div>
                </div>
                <div className="fact-item">
                  <div className="fact-label">Minerals</div>
                  <div className="fact-val">{mapModal.fact.minerals}</div>
                </div>
                <div className="fact-item" style={{ gridColumn: "span 2" }}>
                  <div className="fact-label">Notable</div>
                  <div className="fact-val">{mapModal.fact.notable}</div>
                </div>
              </div>
            </div>
          )}
          </div>
          <div className="map-modal-cta-wrap">
            <button className="map-modal-cta" style={{ display: "block" }} onClick={game.mapCta}>
              {mapModal.cta}
              {game.autoCloseMs !== null && mode !== "peek" && (
                <span key={`${mode}-${view.index}`} className="cta-progress" style={{ animationDuration: `${game.autoCloseMs}ms`, width: "100%" }} aria-hidden />
              )}
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ── Interrogation ────────────────────────────────────────────────────────────
export function InterrogationModal({ game }: { game: KoiGameApi }) {
  const { interrogation } = game;
  const open = !!interrogation;
  const r = interrogation?.result ?? null;
  return (
    <div className={`modal-overlay${open ? " show" : ""}`} aria-hidden={!open}>
      {interrogation && (
        <motion.div
          className="modal-box"
          initial={{ scale: 0.9, y: 20, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 26 }}
          role="dialog"
          aria-modal="true"
          aria-label="Interrogation"
        >
          <div className="modal-title">
            <Svg html={ART.interrogateTitle} />
            INTERROGATION
          </div>
          <div className="modal-subtitle">Answer correctly to earn a free hint!</div>
          <div className="interrogate-witness">
            <div className="interrogate-avatar">
              <Svg html={interrogation.data.witnessSvg ?? ART.witnessDefault} />
            </div>
            <div>
              <div className="interrogate-name">{interrogation.data.witnessName}</div>
              <div className="interrogate-role">{interrogation.data.witnessRole}</div>
            </div>
          </div>
          <div className="interrogate-question">{interrogation.data.question}</div>
          <div className="modal-choices">
            {interrogation.data.options.map((opt, i) => {
              const cls = ["modal-choice"];
              if (r && i === r.correctIndex) cls.push("correct");
              else if (r && i === r.selected) cls.push("wrong");
              return (
                <button key={i} className={cls.join(" ")} style={r ? { pointerEvents: "none" } : undefined} onClick={() => void game.answerInterrogation(i)}>
                  {opt}
                </button>
              );
            })}
          </div>
          <div className={`modal-result${r ? (r.isCorrect ? " good" : " bad") : ""}`}>
            {r ? (r.isCorrect ? "Correct! You earned a free hint!" : "Wrong! No hint earned this time.") : ""}
          </div>
          <button className={`modal-close${r ? " show" : ""}`} onClick={game.closeInterrogation}>
            Continue Investigation &rarr;
          </button>
        </motion.div>
      )}
    </div>
  );
}

// ── How to play: every number and name comes from the admin's settings ───────
export function HowToModal({ game }: { game: KoiGameApi }) {
  const { config, howtoOpen } = game;
  const close = () => game.setHowtoOpen(false);
  const cards =
    config &&
    [
      { icon: ART.htpTrack, h: `Track ${config.characterName}`, p: `Read the witness clue and pick the correct Nigerian state from ${config.choicesPerQuestion} options.` },
      { icon: ART.htpTimer, h: "Beat the Timer", p: `${config.timerSeconds} seconds per clue. Faster answers = more bonus points!` },
      { icon: ART.htpLeads, h: "Protect Your Leads", p: `${config.startLeads} leads total. Wrong answers cost you a lead. Lose all ${config.startLeads} and it's over.` },
      { icon: ART.htpStreak, h: "Build Streaks", p: `${config.points.streakEvery} correct in a row = +${config.points.streakBonus} bonus pts! Keep the streak alive.` },
      { icon: ART.htpHints, h: "Use Hints Wisely", p: `${config.startHints} hints per game. Earn more by winning interrogations!` },
      ...(config.interrogationEvery > 0
        ? [{ icon: ART.htpInterrogate, h: "Interrogate Witnesses", p: `Every ${config.interrogationEvery} states, interrogate a local. Answer correctly for ${config.interrogationHintReward} free hint${config.interrogationHintReward === 1 ? "" : "s"}!` }]
        : []),
      ...(config.finalChase.enabled
        ? [{ icon: ART.bolt, h: "The Final Chase", p: `The last state is a ${config.finalChase.clues}-clue chase against a ${config.finalChase.seconds}-second clock. Crack them all to make the arrest!` }]
        : []),
    ];
  return (
    <div className={`modal-overlay${howtoOpen ? " show" : ""}`} aria-hidden={!howtoOpen} onClick={(e) => e.target === e.currentTarget && close()}>
      {howtoOpen && cards && (
        <motion.div
          className="modal-box how-to-play"
          initial={{ scale: 0.9, y: 20, opacity: 0 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 26 }}
          role="dialog"
          aria-modal="true"
          aria-label="How to play"
        >
          <h3>
            <Svg html={ART.howto} />
            HOW TO PLAY
          </h3>
          <div className="htp-grid">
            {cards.map((c) => (
              <div className="htp-card" key={c.h}>
                <div className="htp-icon">
                  <Svg html={c.icon} />
                </div>
                <h4>{c.h}</h4>
                <p>{c.p}</p>
              </div>
            ))}
          </div>
          <button className="btn-primary" style={{ width: "100%" }} onClick={close}>
            <Svg html={ART.btnGo} />
            Let&apos;s Go!
          </button>
        </motion.div>
      )}
    </div>
  );
}

// ── Feedback banner, toast, confetti ─────────────────────────────────────────
export function Effects({ game }: { game: KoiGameApi }) {
  const { feedback, toast, confetti } = game;
  return (
    <>
      <div className={`feedback-overlay${feedback ? " show" : ""}`} aria-live="polite">
        {feedback && (
          <div key={feedback.key} className={`feedback-banner ${feedback.correct ? "correct" : "wrong"}`}>
            {feedback.text}
          </div>
        )}
      </div>
      {toast && (
        <motion.div className="ach-toast" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} role="status">
          {toast}
        </motion.div>
      )}
      {confetti.map((c) => (
        <div
          key={c.id}
          className="confetti-piece"
          style={{
            left: `${c.left}%`,
            top: -12,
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
