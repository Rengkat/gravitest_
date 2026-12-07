// ─────────────────────────────────────────────────────────────────────────
// Game sound engine — everything is synthesised with the Web Audio API, so
// there are no audio files to download (important on slow mobile data) and
// it keeps working offline. Browsers only allow audio after a user gesture:
// call `unlock()` from a tap/click handler before the first sound.
// ─────────────────────────────────────────────────────────────────────────

export type GameSoundName =
  | "tap" // a letter lands in the answer row
  | "undo" // a letter is taken back
  | "click" // a button / subject chosen
  | "start" // a game begins
  | "tileFlip" // one tile turns green
  | "correct" // a word is solved
  | "coin" // cash is awarded
  | "wrong" // a wrong guess
  | "lifeLost" // a heart is lost
  | "levelClear" // level complete
  | "levelFail" // out of hearts
  | "victory"; // finished every level

export interface PlayOptions {
  /** 0–1, already combined from the user's settings. */
  volume: number;
  /** Position in the word / sequence, used to climb the scale. */
  step?: number;
}

type OscType = OscillatorType;

interface ToneSpec {
  freq: number;
  at?: number; // seconds from now
  dur: number;
  type?: OscType;
  gain?: number;
  slideTo?: number;
  attack?: number;
}

// Major pentatonic — any run of notes sounds pleasant, never "wrong".
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const semis = (base: number, n: number) => base * Math.pow(2, n / 12);

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  /** Create / resume the audio context. Safe to call repeatedly. */
  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private tone(spec: ToneSpec): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + (spec.at ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = spec.type ?? "triangle";
    osc.frequency.setValueAtTime(spec.freq, t0);
    if (spec.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(spec.slideTo, t0 + spec.dur);
    }
    const peak = spec.gain ?? 0.5;
    const attack = spec.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + spec.dur + 0.03);
  }

  private noise(at: number, dur: number, gain: number, cutoff: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + at;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  play(name: GameSoundName, { volume, step = 0 }: PlayOptions): void {
    if (volume <= 0) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    this.master.gain.value = Math.min(1, Math.max(0, volume));

    switch (name) {
      case "tap": {
        const f = semis(392, PENTATONIC[step % PENTATONIC.length]);
        this.tone({ freq: f, dur: 0.11, type: "triangle", gain: 0.55 });
        this.tone({ freq: f * 2, dur: 0.05, type: "sine", gain: 0.18 });
        this.noise(0, 0.02, 0.15, 3000); // woody "tock"
        break;
      }
      case "undo":
        this.tone({ freq: 340, slideTo: 230, dur: 0.1, type: "triangle", gain: 0.35 });
        break;
      case "click":
        this.tone({ freq: 560, dur: 0.06, type: "triangle", gain: 0.4 });
        this.tone({ freq: 840, at: 0.04, dur: 0.07, type: "sine", gain: 0.25 });
        break;
      case "start":
        this.tone({ freq: 260, slideTo: 880, dur: 0.28, type: "sine", gain: 0.4 });
        this.tone({ freq: 523, at: 0.2, dur: 0.18, type: "triangle", gain: 0.4 });
        break;
      case "tileFlip": {
        const f = semis(523, PENTATONIC[step % PENTATONIC.length]);
        this.tone({ freq: f, dur: 0.09, type: "sine", gain: 0.3 });
        break;
      }
      case "correct":
        [523.25, 659.25, 783.99].forEach((f, i) =>
          this.tone({ freq: f, at: i * 0.075, dur: 0.22, type: "triangle", gain: 0.5 }),
        );
        this.tone({ freq: 1046.5, at: 0.24, dur: 0.3, type: "sine", gain: 0.3 });
        break;
      case "coin":
        this.tone({ freq: 987.77, dur: 0.07, type: "square", gain: 0.18 });
        this.tone({ freq: 1318.5, at: 0.07, dur: 0.28, type: "square", gain: 0.18 });
        break;
      case "wrong":
        this.tone({ freq: 190, slideTo: 95, dur: 0.28, type: "sawtooth", gain: 0.4 });
        this.noise(0, 0.12, 0.25, 700);
        break;
      case "lifeLost":
        this.tone({ freq: 330, slideTo: 150, dur: 0.42, type: "sine", gain: 0.5 });
        this.tone({ freq: 165, at: 0.05, slideTo: 80, dur: 0.4, type: "triangle", gain: 0.3 });
        break;
      case "levelClear":
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone({ freq: f, at: i * 0.11, dur: 0.5, type: "triangle", gain: 0.45 }),
        );
        [523.25, 659.25, 783.99].forEach((f) =>
          this.tone({ freq: f, at: 0.5, dur: 0.7, type: "sine", gain: 0.25 }),
        );
        break;
      case "levelFail":
        [440, 349.23, 293.66, 220].forEach((f, i) =>
          this.tone({ freq: f, at: i * 0.2, dur: 0.38, type: "sine", gain: 0.45 }),
        );
        break;
      case "victory": {
        const run = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1568];
        run.forEach((f, i) =>
          this.tone({ freq: f, at: i * 0.12, dur: 0.3, type: "triangle", gain: 0.45 }),
        );
        [523.25, 659.25, 783.99, 1046.5].forEach((f) =>
          this.tone({ freq: f, at: 1.0, dur: 1.0, type: "sine", gain: 0.25 }),
        );
        break;
      }
    }
  }
}

export const gameSound = new GameSoundEngine();
