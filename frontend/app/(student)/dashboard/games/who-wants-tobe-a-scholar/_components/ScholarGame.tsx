"use client";

import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Maximize2, Minimize2, Volume2, VolumeX } from "lucide-react";
import { useScholarGame } from "../_lib/useScholarGame";
import { SubjectSelect } from "./SubjectSelect";
import { GameBoard } from "./GameBoard";
import { Effects, HowToModal, IntroOverlay, LifelineModal, QuitModal, ResultOverlay } from "./Overlays";

export function ScholarGame() {
  const game = useScholarGame();
  const { phase, view, modal, quitOpen, howtoOpen, config } = game;
  const [maximized, setMaximized] = useState(false);

  // Phones get the full screen by default: the board doesn't fit a dashboard card.
  useEffect(() => {
    if (window.matchMedia("(max-width: 700px)").matches) setMaximized(true);
  }, []);

  // Full screen = the dashboard behind it must not scroll.
  useEffect(() => {
    if (!maximized) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [maximized]);

  // Keyboard: A–E answers, Esc closes whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        if (howtoOpen) game.setHowtoOpen(false);
        else if (quitOpen) game.cancelQuit();
        else if (modal && !(modal.kind === "phone" && modal.step === "calling") && !(modal.kind === "crowd" && modal.step === "voting")) game.closeModal();
        return;
      }
      if (phase !== "question" || !view || modal || quitOpen || howtoOpen) return;
      const label = e.key.toUpperCase();
      if (/^[A-Z]$/.test(label) && view.question.options.some((o) => o.label === label)) {
        game.pick(label);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, view, modal, quitOpen, howtoOpen, game]);

  const inGame = view && (phase === "question" || phase === "locking" || phase === "revealing");

  return (
    <div className={`wwtbas-scholar-game ${maximized ? "wwtbas-maximized" : "wwtbas-embedded"}`}>
      <div className="stars" aria-hidden="true" />

      <button
        className="wwtbas-maximize-btn"
        onClick={() => setMaximized((m) => !m)}
        title={maximized ? "Exit full screen" : "Full screen"}
        aria-label={maximized ? "Exit full screen" : "Full screen"}
      >
        {maximized ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
      </button>
      <button
        className="wwtbas-maximize-btn wwtbas-sound-btn"
        onClick={game.toggleSound}
        aria-pressed={game.soundOn}
        title={game.soundOn ? "Mute sound" : "Turn sound on"}
        aria-label={game.soundOn ? "Mute sound" : "Turn sound on"}
      >
        {game.soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>

      <div className="wwtbas-scroll">
        {inGame ? <GameBoard game={game} /> : <SubjectSelect game={game} />}
      </div>

      {/* Overlays sit OUTSIDE the scroller so they never scroll away with the board. */}
      <div className={`toast ${game.toast ? "show" : ""}`} role="status" aria-live="polite">
        {game.toast}
      </div>
      <Effects game={game} />

      <AnimatePresence>{phase === "intro" && game.introSubject && <IntroOverlay key="intro" subject={game.introSubject} config={config} />}</AnimatePresence>
      <AnimatePresence>{modal && <LifelineModal key="ll" game={game} />}</AnimatePresence>
      <AnimatePresence>{quitOpen && <QuitModal key="quit" game={game} />}</AnimatePresence>
      <AnimatePresence>
        {howtoOpen && config && <HowToModal key="howto" config={config} onClose={() => game.setHowtoOpen(false)} />}
      </AnimatePresence>
      <AnimatePresence>{phase === "ended" && game.result && <ResultOverlay key="result" game={game} />}</AnimatePresence>
    </div>
  );
}
