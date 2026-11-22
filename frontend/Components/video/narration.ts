import { clampRate, estimateNarrationMs, type LessonStep } from "@/lib/video/lesson";

export interface NarrationOptions {
  rate: number;
  muted: boolean;
  voice: SpeechSynthesisVoice | null;
}

// Chrome garbage-collects an utterance that nothing references and then never fires `end`, which would
// freeze the lesson mid-step. Holding them here until they finish prevents that.
const alive = new Set<SpeechSynthesisUtterance>();

// iOS Safari only lets an <audio> element play if play() was called from a tap — and a lesson plays many
// clips one after another, long after the tap. The trick: the Play tap creates ONE element and starts it
// (silently); from then on that same element can be re-pointed at each step's clip.
let sharedAudio: HTMLAudioElement | null = null;

/** A tiny valid silent WAV (8-bit mono, 8 kHz, ~50 ms) as a data URI — used only to unlock audio playback. */
export function silentWavDataUri(): string {
  const samples = 400;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, s: string) => [...s].forEach((c, i) => (bytes[offset + i] = c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 8000, true); // sample rate
  view.setUint32(28, 8000, true); // byte rate
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(0x80, 44); // 8-bit silence
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(binary)}`;
}

export function speechAvailable(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

/**
 * Call from the Play click. iOS Safari only lets a page speak after a user gesture; a lesson loads
 * seconds after the tap that opened it, so Play itself must "unlock" speech.
 */
export function primeSpeech(): void {
  if (typeof Audio !== "undefined") {
    try {
      sharedAudio ??= new Audio();
      sharedAudio.src = silentWavDataUri();
      void sharedAudio.play().catch(() => {});
    } catch {
      /* best effort */
    }
  }
  if (!speechAvailable()) return;
  try {
    const u = new SpeechSynthesisUtterance("");
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch {
    /* best effort */
  }
}

/**
 * Narrate ONE step and call `onDone` exactly once when it has finished. Returns a cancel function that
 * stops everything WITHOUT calling `onDone` (used for pause, seek and close).
 *
 * Strategy, best first: server audio → the browser's voice → a silent timer sized to the narration (so
 * the lesson still plays, with captions, when sound is off or the device cannot speak).
 */
export function narrate(step: LessonStep, opts: NarrationOptions, onDone: () => void): () => void {
  const rate = clampRate(opts.rate);
  const expectedMs = estimateNarrationMs(step.narration, rate);
  const timers: ReturnType<typeof setTimeout>[] = [];
  let finished = false;
  let teardown: () => void = () => {};

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    teardown();
    onDone();
  };
  // If the engine never reports completion (a known browser failure), do not leave the student stuck.
  const watchdog = () => timers.push(setTimeout(finish, expectedMs * 2.5 + 4000));
  const silentTimer = () => timers.push(setTimeout(finish, expectedMs));

  const speak = (): boolean => {
    if (!speechAvailable()) return false;
    try {
      const synth = window.speechSynthesis;
      synth.cancel(); // clears a stalled queue (long-idle Chrome)
      const u = new SpeechSynthesisUtterance(step.narration);
      u.rate = rate;
      u.lang = opts.voice?.lang ?? "en-GB";
      if (opts.voice) u.voice = opts.voice;
      alive.add(u);
      u.onend = () => {
        alive.delete(u);
        finish();
      };
      u.onerror = (e) => {
        alive.delete(u);
        // We cancel on purpose when pausing or seeking; that is not a failure.
        if (e.error === "canceled" || e.error === "interrupted") return;
        finish();
      };
      teardown = () => {
        alive.delete(u);
        u.onend = null;
        u.onerror = null;
        synth.cancel();
      };
      synth.speak(u);
      watchdog();
      return true;
    } catch {
      return false;
    }
  };

  const playAudio = (): boolean => {
    if (typeof Audio === "undefined" || !step.audioUrl) return false;
    try {
      // Reuse the element the Play tap unlocked, when there is one (see sharedAudio).
      const audio = sharedAudio ?? new Audio();
      audio.src = step.audioUrl;
      audio.defaultPlaybackRate = rate; // setting src resets the rate to the default, so set both
      audio.playbackRate = rate;
      audio.onended = finish;
      audio.onerror = () => {
        if (finished) return;
        teardown();
        if (!speak()) silentTimer();
      };
      teardown = () => {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
      };
      void audio.play().catch(() => {
        if (finished) return;
        teardown();
        if (!speak()) silentTimer();
      });
      watchdog();
      return true;
    } catch {
      return false;
    }
  };

  if (opts.muted) silentTimer();
  else if (!playAudio() && !speak()) silentTimer();

  return () => {
    finished = true;
    timers.forEach(clearTimeout);
    teardown();
  };
}
