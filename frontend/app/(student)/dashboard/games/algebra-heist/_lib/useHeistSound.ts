"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getHeistSound } from "./sound";

/** Binds a component to the shared Heist sound manager: persisted toggle, autoplay unlock, pause on hidden tab. */
export function useHeistSound(defaultOn: boolean) {
  const sound = getHeistSound();
  const enabled = useSyncExternalStore(
    (cb) => sound.subscribe(cb),
    () => sound.isEnabled(),
    () => true,
  );
  const unlocked = useSyncExternalStore(
    (cb) => sound.subscribe(cb),
    () => sound.isUnlocked(),
    () => false,
  );

  useEffect(() => {
    sound.initEnabled(defaultOn);
  }, [sound, defaultOn]);

  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    const onVis = () => sound.setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("visibilitychange", onVis);
      sound.stopAll(200); // leaving the game screen silences it
    };
  }, [sound]);

  const toggle = useCallback(() => {
    sound.unlock();
    sound.setEnabled(!sound.isEnabled());
  }, [sound]);

  return { sound, enabled, unlocked, toggle };
}
