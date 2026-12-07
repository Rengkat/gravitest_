"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSettings } from "@/lib/api/settings";
import { gameSound, type GameSoundName } from "@/lib/games/sound-engine";
import { useGameSoundStore } from "@/lib/store/gameSoundStore";

/**
 * Sound for games, wired to the player's own Settings:
 *   • "Sound effects" off  → silent
 *   • "Sound volume"       → master volume (0–100)
 * plus the quick mute button kept in the game header.
 */
export function useGameSound() {
  const muted = useGameSoundStore((s) => s.muted);
  const toggle = useGameSoundStore((s) => s.toggle);

  const { data: settings } = useQuery({
    queryKey: ["user-settings"],
    queryFn: getSettings,
    staleTime: 5 * 60 * 1000,
  });

  // Until settings load (or if they fail) fall back to sound on, 70%.
  const effectsOn = settings?.soundEffects ?? true;
  const volume = useMemo(() => {
    const v = typeof settings?.soundVolume === "number" ? settings.soundVolume : 70;
    return Math.min(1, Math.max(0, v / 100));
  }, [settings?.soundVolume]);

  const enabled = effectsOn && !muted;

  /** Call from a tap/click so the browser allows audio. */
  const unlock = useCallback(() => gameSound.unlock(), []);

  const play = useCallback(
    (name: GameSoundName, step?: number) => {
      if (!enabled) return;
      gameSound.play(name, { volume, step });
    },
    [enabled, volume],
  );

  return { play, unlock, muted, toggleMute: toggle, soundAllowed: effectsOn };
}
