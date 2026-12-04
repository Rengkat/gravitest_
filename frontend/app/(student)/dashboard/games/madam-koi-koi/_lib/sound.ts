// Sound for "Where is Madam Koi Koi?".
//
// Music: seven tracks cut from the supplied "Tense Cinematic" compilation, loudness-normalised
// (EBU R128, -20 LUFS) and encoded at 80 kbps (the 78 MB original was split by silence detection).
// Which track plays where is decided here and only here. The assignment was made from measured
// loudness / brightness / pulse density, not by ear, so swap any `src` to re-map.
//
// Effects: the prototype's own synthesized tones (correct / wrong / tick / streak), reproduced
// exactly from the HTML, played through the same AudioContext.

export type TrackKey = "lobby" | "bedA" | "bedB" | "finalChase" | "interrogation" | "victory" | "defeat";

interface TrackDef {
  src: string;
  gain: number;
  loop?: boolean;
}

const BASE = "/sounds/koi-koi/";

export const TRACKS: Record<TrackKey, TrackDef> = {
  lobby: { src: `${BASE}lobby.mp3`, gain: 0.7, loop: true }, // quiet, atmospheric build
  bedA: { src: `${BASE}bed-a.mp3`, gain: 0.55, loop: true }, // steady dark tension: early cases
  bedB: { src: `${BASE}bed-b.mp3`, gain: 0.55, loop: true }, // steady dark tension: later cases
  finalChase: { src: `${BASE}final-chase.mp3`, gain: 0.7, loop: true }, // the most pulsed track
  interrogation: { src: `${BASE}interrogation.mp3`, gain: 0.6, loop: true }, // brighter, edgier
  victory: { src: `${BASE}victory.mp3`, gain: 0.75 },
  defeat: { src: `${BASE}defeat.mp3`, gain: 0.7 },
};

export interface PlayOptions {
  fadeIn?: number; // ms
  /** Stop (with a short fade) after this many ms — for long tracks used as a sting. */
  maxMs?: number;
  /** Restart from 0 even if already playing. */
  restart?: boolean;
  loop?: boolean;
  /** Called when the track plays through to its end (not when it is stopped or replaced). */
  onEnded?: () => void;
}

const STORAGE_KEY = "gravitest.koi.sound";
const MUSIC_LEVEL = 0.85;
const FX_LEVEL = 1;
const DUCKED = 0.18;

interface Node {
  el: HTMLAudioElement;
  gain: GainNode | null;
  stopTimer: ReturnType<typeof setTimeout> | null;
  capTimer: ReturnType<typeof setTimeout> | null;
}

class KoiSound {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private nodes = new Map<TrackKey, Node>();
  private currentMusic: TrackKey | null = null;
  private enabled = true;
  private listeners = new Set<() => void>();

  // ── enabled flag (persisted) ────────────────────────────────
  initEnabled(defaultOn: boolean) {
    if (typeof window === "undefined") return;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      /* private mode: fall back to the default */
    }
    this.enabled = stored === null ? defaultOn : stored === "1";
    this.emit();
  }
  isEnabled() {
    return this.enabled;
  }
  setEnabled(on: boolean) {
    this.enabled = on;
    try {
      window.localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (!on) this.stopAll(250);
    this.emit();
  }
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    this.listeners.forEach((l) => l());
  }

  // ── autoplay unlock: call from a user gesture ───────────────
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.musicBus = this.ctx.createGain();
      this.fxBus = this.ctx.createGain();
      this.musicBus.gain.value = MUSIC_LEVEL;
      this.fxBus.gain.value = FX_LEVEL;
      this.musicBus.connect(this.ctx.destination);
      this.fxBus.connect(this.ctx.destination);
      this.emit(); // components waiting on the first gesture can now start their music
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }
  isUnlocked() {
    return this.ctx !== null;
  }

  /** Pause/resume the whole graph with the tab's visibility. */
  setPaused(paused: boolean) {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else if (this.enabled) void this.ctx.resume();
  }

  // ── internals ───────────────────────────────────────────────
  private node(key: TrackKey): Node | null {
    if (!this.ctx) return null;
    let n = this.nodes.get(key);
    if (n) return n;
    const def = TRACKS[key];
    const el = new Audio(def.src);
    el.preload = "none";
    el.loop = !!def.loop;
    let gain: GainNode | null = null;
    try {
      const src = this.ctx.createMediaElementSource(el);
      gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.musicBus!);
    } catch {
      gain = null; // fall back to element.volume
    }
    n = { el, gain, stopTimer: null, capTimer: null };
    this.nodes.set(key, n);
    return n;
  }

  private ramp(n: Node, target: number, ms: number) {
    if (n.gain && this.ctx) {
      const p = n.gain.gain;
      const now = this.ctx.currentTime;
      p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      p.linearRampToValueAtTime(target, now + Math.max(0.01, ms / 1000));
    } else {
      n.el.volume = Math.min(1, Math.max(0, target));
    }
  }

  private clearTimers(n: Node) {
    if (n.stopTimer) clearTimeout(n.stopTimer);
    if (n.capTimer) clearTimeout(n.capTimer);
    n.stopTimer = n.capTimer = null;
  }

  // ── public API ──────────────────────────────────────────────
  play(key: TrackKey, opts: PlayOptions = {}) {
    if (!this.enabled || !this.ctx) return;
    const def = TRACKS[key];
    const n = this.node(key);
    if (!n) return;

    if (this.currentMusic && this.currentMusic !== key) {
      this.stop(this.currentMusic, 700);
    }
    this.clearTimers(n);
    if (opts.loop !== undefined) n.el.loop = opts.loop;
    const already = !n.el.paused && !n.el.ended;
    if (!already || opts.restart) {
      try {
        n.el.currentTime = 0;
      } catch {
        /* not seekable yet */
      }
    }
    if (n.gain) n.gain.gain.value = already && !opts.restart ? n.gain.gain.value : 0;
    else n.el.volume = 0;
    void n.el.play().catch(() => {
      /* blocked until a gesture — the next unlock() retries naturally */
    });
    this.ramp(n, def.gain, opts.fadeIn ?? 700);
    this.currentMusic = key;
    if (opts.onEnded) {
      const cb = opts.onEnded;
      n.el.addEventListener(
        "ended",
        () => {
          if (this.currentMusic === key) cb();
        },
        { once: true },
      );
    }
    if (opts.maxMs) n.capTimer = setTimeout(() => this.stop(key, 500), opts.maxMs);
  }

  stop(key: TrackKey, fadeMs = 400) {
    const n = this.nodes.get(key);
    if (!n) return;
    this.clearTimers(n);
    this.ramp(n, 0, fadeMs);
    n.stopTimer = setTimeout(() => {
      n.el.pause();
      n.stopTimer = null;
    }, fadeMs + 60);
    if (this.currentMusic === key) this.currentMusic = null;
  }

  stopMusic(fadeMs = 600) {
    if (this.currentMusic) this.stop(this.currentMusic, fadeMs);
  }

  stopAll(fadeMs = 300) {
    for (const key of this.nodes.keys()) this.stop(key, fadeMs);
    this.currentMusic = null;
  }

  /** Lower the music (e.g. under applause or a lifeline) without stopping it. */
  duck(ms = 300) {
    if (!this.musicBus || !this.ctx) return;
    const p = this.musicBus.gain;
    const now = this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(MUSIC_LEVEL * DUCKED, now + ms / 1000);
  }
  unduck(ms = 600) {
    if (!this.musicBus || !this.ctx) return;
    const p = this.musicBus.gain;
    const now = this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(MUSIC_LEVEL, now + ms / 1000);
  }


  // ── the prototype's synthesized effects (HTML: playTone / soundCorrect / ...) ──
  private tone(freq: number, type: OscillatorType, duration: number, vol = 0.3) {
    if (!this.enabled || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.fxBus!);
      osc.type = type;
      osc.frequency.value = freq;
      const t = this.ctx.currentTime;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.start();
      osc.stop(t + duration);
    } catch {
      /* effects are best-effort */
    }
  }
  correct() {
    this.tone(523, "sine", 0.1);
    setTimeout(() => this.tone(659, "sine", 0.1), 100);
    setTimeout(() => this.tone(784, "sine", 0.2), 200);
  }
  wrong() {
    this.tone(200, "sawtooth", 0.3);
    setTimeout(() => this.tone(150, "sawtooth", 0.3), 150);
  }
  tick() {
    this.tone(800, "square", 0.05, 0.1);
  }
  streak() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, "sine", 0.15), i * 80));
  }

  current(): TrackKey | null {
    return this.currentMusic;
  }
}

let instance: KoiSound | null = null;
export function getKoiSound(): KoiSound {
  if (!instance) instance = new KoiSound();
  return instance;
}


/** Which case bed plays for case `index` (0-based) of `rounds` normal rounds: first half A, second half B. */
export function bedForCase(index: number, rounds: number): TrackKey {
  return index < Math.ceil(rounds / 2) ? "bedA" : "bedB";
}
