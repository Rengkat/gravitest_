// Sound for "Who Wants to Be a Scholar?".
//
// Tracks are streamed <audio> elements routed through the Web Audio API, which
// gives us (a) reliable fades on iOS Safari — HTMLAudioElement.volume is
// read-only there — and (b) a single unlock point for the browser's autoplay
// policy. Nothing is decoded into memory, so the ~18 MB pack costs bandwidth
// only for the tracks a player actually reaches.
//
// Per-track `gain` evens out the pack: the tracks' mean loudness spans about
// 7 dB (Opening Theme -15.6 dB … Phone a Friend -22.2 dB, measured with
// ffmpeg volumedetect), so each is attenuated toward a common -22 dB.

export type TrackKey =
  | "opening"
  | "contestants"
  | "explain"
  | "letsPlay"
  | "bedEasy"
  | "bedMedium"
  | "bedHard"
  | "bedHighStakes"
  | "milestone"
  | "applause"
  | "lifeline5050"
  | "lifelinePhone"
  | "lifelineAudience"
  | "audienceVoting"
  | "lifelineHost";

interface TrackDef {
  src: string;
  gain: number;
  /** music = one at a time, crossfaded; fx = layered over the music. */
  channel: "music" | "fx";
  loop?: boolean;
}

const BASE = "/sounds/scholar/";

// Which file plays where is decided here and only here — swap a src to re-map.
export const TRACKS: Record<TrackKey, TrackDef> = {
  // Lobby / subject select: the opening theme once, then "Meet the Contestants" on loop (the show's order)
  opening: { src: `${BASE}opening-theme.mp3`, gain: 0.48, channel: "music" },
  contestants: { src: `${BASE}meet-the-contestants.mp3`, gain: 0.69, channel: "music", loop: true },
  // "How to play" panel
  explain: { src: `${BASE}explain-the-game.mp3`, gain: 0.81, channel: "music" },
  // Intro card before question 1
  letsPlay: { src: `${BASE}lets-play.mp3`, gain: 0.72, channel: "music" },
  // Question beds, by stage of the game
  bedEasy: { src: `${BASE}bed-easy.mp3`, gain: 0.8, channel: "music", loop: true },
  bedMedium: { src: `${BASE}bed-medium.mp3`, gain: 0.68, channel: "music", loop: true },
  bedHard: { src: `${BASE}bed-hard.mp3`, gain: 0.68, channel: "music", loop: true },
  bedHighStakes: { src: `${BASE}bed-high-stakes.mp3`, gain: 0.71, channel: "music", loop: true },
  // Milestone cleared / jackpot
  milestone: { src: `${BASE}milestone.mp3`, gain: 0.68, channel: "music" },
  applause: { src: `${BASE}applause.mp3`, gain: 0.58, channel: "fx" },
  // Lifelines
  lifeline5050: { src: `${BASE}lifeline-5050.mp3`, gain: 0.68, channel: "fx" },
  lifelinePhone: { src: `${BASE}lifeline-phone.mp3`, gain: 1, channel: "music", loop: true },
  lifelineAudience: { src: `${BASE}lifeline-audience.mp3`, gain: 0.94, channel: "music" },
  audienceVoting: { src: `${BASE}audience-voting.mp3`, gain: 0.69, channel: "music", loop: true },
  lifelineHost: { src: `${BASE}lifeline-host.mp3`, gain: 0.93, channel: "fx" },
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

const STORAGE_KEY = "gravitest.scholar.sound";
const MUSIC_LEVEL = 0.85;
const FX_LEVEL = 1;
const DUCKED = 0.18;

interface Node {
  el: HTMLAudioElement;
  gain: GainNode | null;
  stopTimer: ReturnType<typeof setTimeout> | null;
  capTimer: ReturnType<typeof setTimeout> | null;
}

class ScholarSound {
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
      gain.connect(def.channel === "music" ? this.musicBus! : this.fxBus!);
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

    if (def.channel === "music" && this.currentMusic && this.currentMusic !== key) {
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
    this.ramp(n, def.gain, opts.fadeIn ?? (def.channel === "music" ? 600 : 80));
    if (def.channel === "music") this.currentMusic = key;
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

  current(): TrackKey | null {
    return this.currentMusic;
  }
}

let instance: ScholarSound | null = null;
export function getScholarSound(): ScholarSound {
  if (!instance) instance = new ScholarSound();
  return instance;
}

/** Which question bed plays for question `index` of `total` (matches the server's difficulty tiers). */
export function bedForQuestion(index: number, total: number): TrackKey {
  if (total >= 6 && index >= total - 2) return "bedHighStakes";
  const third = total / 3;
  if (index < Math.round(third)) return "bedEasy";
  if (index < Math.round(third * 2)) return "bedMedium";
  return "bedHard";
}
