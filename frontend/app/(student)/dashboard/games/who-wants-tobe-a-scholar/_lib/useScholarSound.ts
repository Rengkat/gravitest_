"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getScholarSound } from "./sound";

/**
 * Binds a component to the shared sound manager: the on/off toggle (persisted,
 * defaulting to the admin's setting), the one-time autoplay unlock on the first
 * tap/key press, and pausing audio while the tab is hidden.
 */
export function useScholarSound(defaultOn: boolean) {
  const sound = getScholarSound();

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
    window.addEventListener("pointerdown", unlock, { once: false, passive: true });
    window.addEventListener("keydown", unlock, { once: false });
    const onVis = () => sound.setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [sound]);

  const toggle = useCallback(() => {
    sound.unlock();
    sound.setEnabled(!sound.isEnabled());
  }, [sound]);

  return { sound, enabled, unlocked, toggle };
}
