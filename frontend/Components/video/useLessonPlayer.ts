"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { GAP_MS, clampRate, pickVoice, type LessonStep } from "@/lib/video/lesson";
import { narrate, primeSpeech, speechAvailable } from "./narration";

export type PlayerStatus = "idle" | "playing" | "paused" | "ended";

export interface PlayerPrefs {
  rate: number;
  muted: boolean;
  captions: boolean;
}

const PREFS_KEY = "sabi-video-prefs";
const DEFAULT_PREFS: PlayerPrefs = { rate: 1, muted: false, captions: true };
export const RATES = [0.75, 1, 1.25, 1.5] as const;

// A student's speed / mute / caption choice should stick from lesson to lesson.
function loadPrefs(): PlayerPrefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? "null") as Partial<PlayerPrefs> | null;
    return {
      rate: typeof raw?.rate === "number" ? clampRate(raw.rate) : DEFAULT_PREFS.rate,
      muted: typeof raw?.muted === "boolean" ? raw.muted : DEFAULT_PREFS.muted,
      captions: typeof raw?.captions === "boolean" ? raw.captions : DEFAULT_PREFS.captions,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: PlayerPrefs) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* private mode / storage full: the preference just does not persist */
  }
}

/** Voices load asynchronously (and on some browsers only after `voiceschanged`). */
function useBestVoice(): SpeechSynthesisVoice | null {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  useEffect(() => {
    if (!speechAvailable()) return;
    const synth = window.speechSynthesis;
    const update = () => setVoice(pickVoice(synth.getVoices()));
    update();
    synth.addEventListener?.("voiceschanged", update);
    return () => synth.removeEventListener?.("voiceschanged", update);
  }, []);
  return voice;
}

/**
 * The lesson's clock. Playback is a small state machine driven by one effect: while `playing`, narrate
 * the current step, then move to the next. Pause, seek, speed and mute simply change the inputs, and the
 * effect's cleanup cancels whatever was speaking — so there are no stale timers or callbacks to chase.
 * Pausing and resuming restarts the CURRENT step's narration: browsers' own pause/resume for speech is
 * unreliable (Android Chrome ignores it), and a step is only a sentence or two.
 */
export function useLessonPlayer(steps: LessonStep[]) {
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<PlayerStatus>("idle");
  const [prefs, setPrefs] = useState<PlayerPrefs>(loadPrefs);
  const voice = useBestVoice();
  const last = steps.length - 1;

  useEffect(() => {
    if (status !== "playing") return;
    const step = steps[index];
    if (!step) return;

    let cancelled = false;
    let gap: ReturnType<typeof setTimeout> | undefined;
    const stop = narrate(step, { rate: prefs.rate, muted: prefs.muted, voice }, () => {
      if (cancelled) return;
      gap = setTimeout(() => {
        if (cancelled) return;
        if (index >= last) setStatus("ended");
        else setIndex(index + 1);
      }, GAP_MS / prefs.rate);
    });
    return () => {
      cancelled = true;
      if (gap) clearTimeout(gap);
      stop();
    };
  }, [status, index, steps, prefs.rate, prefs.muted, voice, last]);

  const updatePrefs = useCallback((patch: Partial<PlayerPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch, rate: clampRate(patch.rate ?? p.rate) };
      savePrefs(next);
      return next;
    });
  }, []);

  const play = useCallback(() => {
    primeSpeech();
    if (status === "ended") setIndex(0);
    setStatus("playing");
  }, [status]);

  const pause = useCallback(() => setStatus("paused"), []);

  const replay = useCallback(() => {
    primeSpeech();
    setIndex(0);
    setStatus("playing");
  }, []);

  const goTo = useCallback(
    (i: number) => {
      setIndex(Math.min(Math.max(0, i), last));
      // Seeking from the poster or the end card shows that step, paused, rather than auto-starting.
      setStatus((s) => (s === "idle" || s === "ended" ? "paused" : s));
    },
    [last],
  );

  return useMemo(
    () => ({
      index,
      status,
      prefs,
      voice,
      speechSupported: speechAvailable(),
      total: steps.length,
      play,
      pause,
      toggle: () => (status === "playing" ? pause() : play()),
      replay,
      goTo,
      next: () => goTo(index + 1),
      prev: () => goTo(index - 1),
      setRate: (rate: number) => updatePrefs({ rate }),
      setMuted: (muted: boolean) => updatePrefs({ muted }),
      setCaptions: (captions: boolean) => updatePrefs({ captions }),
    }),
    [index, status, prefs, voice, steps.length, play, pause, replay, goTo, updatePrefs],
  );
}
