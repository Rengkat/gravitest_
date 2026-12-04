"use client";

import { useEffect, useState } from "react";
import { Maximize2, Minimize2, Volume2, VolumeX } from "lucide-react";
import { useKoiGame } from "../_lib/useKoiGame";
import { EndScreen, GameScreen, MenuScreen } from "./KoiScreens";
import { Effects, HowToModal, InterrogationModal, MapModal } from "./KoiModals";

export function KoiGame() {
  const game = useKoiGame();
  const { phase, view } = game;
  const [maximized, setMaximized] = useState(false);

  // Phones get the full screen by default: the board doesn't fit a dashboard card.
  useEffect(() => {
    if (window.matchMedia("(max-width: 700px)").matches) setMaximized(true);
  }, []);

  useEffect(() => {
    if (!maximized) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [maximized]);

  // Keyboard: A–F answer, Esc closes the map / how-to.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        if (game.howtoOpen) game.setHowtoOpen(false);
        else if (game.mapModal?.mode === "peek") game.mapCta();
        return;
      }
      if (phase !== "playing" || !view || game.answered || game.mapModal || game.interrogation || game.howtoOpen) return;
      const idx = "ABCDEF".indexOf(e.key.toUpperCase());
      if (idx >= 0 && view.choices[idx]) game.pick(view.choices[idx].key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, view, game]);

  return (
    <div className={`koi-game ${maximized ? "koi-maximized" : "koi-embedded"}`}>
      <button
        className="koi-ctl"
        onClick={() => setMaximized((m) => !m)}
        title={maximized ? "Exit full screen" : "Full screen"}
        aria-label={maximized ? "Exit full screen" : "Full screen"}>
        {maximized ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
      </button>
      <button
        className="koi-ctl koi-sound"
        onClick={game.toggleSound}
        aria-pressed={game.soundOn}
        title={game.soundOn ? "Mute sound" : "Turn sound on"}
        aria-label={game.soundOn ? "Mute sound" : "Turn sound on"}>
        {game.soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>

      <div className="koi-scroll">
        {phase === "playing" && view ? (
          <GameScreen game={game} />
        ) : phase === "ended" ? (
          <EndScreen game={game} />
        ) : (
          <MenuScreen game={game} />
        )}
      </div>

      {/* Overlays live OUTSIDE the scroller so they never scroll away with the board. */}
      <MapModal game={game} />
      <InterrogationModal game={game} />
      <HowToModal game={game} />
      <Effects game={game} />
    </div>
  );
}
