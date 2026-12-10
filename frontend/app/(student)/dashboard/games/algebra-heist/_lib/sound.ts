// Sound for Biodun's Algebra Heist.
//
// Music reuses the Madam Koi Koi tracks (same files, nothing copied): the lobby bed on the menu,
// the two tension beds through the rooms, the pulsed "final chase" track in the last room and
// whenever the monster is close, then victory / defeat stings. Effects are synthesized (no files).

export type HeistTrack = "lobby" | "bedA" | "bedB" | "chase" | "victory" | "defeat";

const BASE = "/sounds/koi-koi/";
const TRACKS: Record<HeistTrack, { src: string; gain: number; loop?: boolean }> = {
  lobby: { src: `${BASE}lobby.mp3`, gain: 0.6, loop: true },
  bedA: { src: `${BASE}bed-a.mp3`, gain: 0.5, loop: true },
  bedB: { src: `${BASE}bed-b.mp3`, gain: 0.5, loop: true },
  chase: { src: `${BASE}final-chase.mp3`, gain: 0.65, loop: true },
  victory: { src: `${BASE}victory.mp3`, gain: 0.75 },
  defeat: { src: `${BASE}defeat.mp3`, gain: 0.7 },
};

const STORAGE_KEY = "gravitest.heist.sound";
const MUSIC_LEVEL = 0.85;

interface Node {
  el: HTMLAudioElement;
  gain: GainNode | null;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

class HeistSound {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private nodes = new Map<HeistTrack, Node>();
  private current: HeistTrack | null = null;
  private enabled = true;
  private listeners = new Set<() => void>();

  initEnabled(defaultOn: boolean) {
    if (typeof window === "undefined") return;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      /* private mode */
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

  /** Call from a user gesture (browsers block audio before one). */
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
      this.musicBus.connect(this.ctx.destination);
      this.fxBus.connect(this.ctx.destination);
      this.emit();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }
  isUnlocked() {
    return this.ctx !== null;
  }
  setPaused(paused: boolean) {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else if (this.enabled) void this.ctx.resume();
  }

  private node(key: HeistTrack): Node | null {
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
      gain = null;
    }
    n = { el, gain, stopTimer: null };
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

  play(key: HeistTrack, opts: { fadeIn?: number; restart?: boolean } = {}) {
    if (!this.enabled || !this.ctx) return;
    if (this.current === key && !opts.restart) return;
    const n = this.node(key);
    if (!n) return;
    if (this.current && this.current !== key) this.stop(this.current, 700);
    if (n.stopTimer) clearTimeout(n.stopTimer);
    n.stopTimer = null;
    try {
      n.el.currentTime = 0;
    } catch {
      /* not seekable yet */
    }
    if (n.gain) n.gain.gain.value = 0;
    else n.el.volume = 0;
    void n.el.play().catch(() => undefined);
    this.ramp(n, TRACKS[key].gain, opts.fadeIn ?? 700);
    this.current = key;
  }

  stop(key: HeistTrack, fadeMs = 400) {
    const n = this.nodes.get(key);
    if (!n) return;
    if (n.stopTimer) clearTimeout(n.stopTimer);
    this.ramp(n, 0, fadeMs);
    n.stopTimer = setTimeout(() => {
      n.el.pause();
      n.stopTimer = null;
    }, fadeMs + 60);
    if (this.current === key) this.current = null;
  }
  stopMusic(fadeMs = 600) {
    if (this.current) this.stop(this.current, fadeMs);
  }
  stopAll(fadeMs = 300) {
    for (const k of this.nodes.keys()) this.stop(k, fadeMs);
    this.current = null;
  }
  playing() {
    return this.current;
  }

  // ── synthesized effects ─────────────────────────────────────
  private tone(freq: number, type: OscillatorType, dur: number, vol = 0.25, delay = 0, slideTo?: number) {
    if (!this.enabled || !this.ctx || !this.fxBus) return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.fxBus);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      /* effects are best-effort */
    }
  }
  private noise(dur: number, vol = 0.2, freq = 800, delay = 0) {
    if (!this.enabled || !this.ctx || !this.fxBus) return;
    try {
      const t = this.ctx.currentTime + delay;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(f);
      f.connect(g);
      g.connect(this.fxBus);
      src.start(t);
    } catch {
      /* ignore */
    }
  }

  pickup() {
    this.tone(660, "triangle", 0.06, 0.12);
  }
  drop() {
    this.tone(180, "sine", 0.09, 0.22);
    this.noise(0.05, 0.08, 1500);
  }
  correct() {
    [523, 659, 784].forEach((f, i) => this.tone(f, "sine", i === 2 ? 0.22 : 0.1, 0.25, i * 0.09));
  }
  wrong() {
    this.tone(200, "sawtooth", 0.28, 0.22);
    this.tone(150, "sawtooth", 0.3, 0.22, 0.14);
  }
  doorOpen() {
    this.noise(0.12, 0.18, 2500);
    [392, 523, 659, 880].forEach((f, i) => this.tone(f, "triangle", 0.16, 0.22, 0.08 + i * 0.07));
    this.noise(0.5, 0.12, 400, 0.3); // the door swinging
  }
  roomClear() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, "sine", 0.2, 0.22, i * 0.09));
  }
  streak() {
    [659, 784, 988, 1319].forEach((f, i) => this.tone(f, "sine", 0.14, 0.2, i * 0.06));
  }
  hint() {
    this.tone(880, "sine", 0.12, 0.18);
    this.tone(1175, "sine", 0.2, 0.18, 0.1);
  }
  tick() {
    this.tone(800, "square", 0.05, 0.08);
  }
  growl() {
    this.tone(95, "sawtooth", 0.55, 0.3, 0, 55);
    this.noise(0.5, 0.18, 300);
  }
  caught() {
    this.growl();
    this.tone(70, "square", 0.7, 0.3, 0.15, 35);
  }
}

let instance: HeistSound | null = null;
export function getHeistSound(): HeistSound {
  if (!instance) instance = new HeistSound();
  return instance;
}

/** Which bed plays for a room: first half A, second half B, the last room (or a close monster) the chase. */
export function trackForRoom(room: number, totalRooms: number, danger: number): HeistTrack {
  if (room >= totalRooms || danger >= 0.55) return "chase";
  return room <= Math.ceil(totalRooms / 2) ? "bedA" : "bedB";
}
