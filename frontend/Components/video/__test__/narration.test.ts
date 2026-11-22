import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estimateNarrationMs, type LessonStep } from "@/lib/video/lesson";
import { narrate, silentWavDataUri } from "../narration";

const step = (narration = "Subtract six from both sides.", audioUrl?: string): LessonStep => ({
  narration,
  board: { type: "text", text: "x", emphasis: "normal" },
  audioUrl,
});
const OPTS = { rate: 1, muted: false, voice: null };

class FakeUtterance {
  static last: FakeUtterance | null = null;
  rate = 1;
  lang = "";
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(public text: string) {
    FakeUtterance.last = this;
  }
}

describe("silentWavDataUri", () => {
  it("is a well-formed PCM WAV, so the browser accepts it as playable audio", () => {
    const uri = silentWavDataUri();
    expect(uri.startsWith("data:audio/wav;base64,")).toBe(true);
    const bin = atob(uri.split(",")[1]);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    const tag = (o: number) => String.fromCharCode(...bytes.slice(o, o + 4));
    expect(tag(0)).toBe("RIFF");
    expect(tag(8)).toBe("WAVE");
    expect(tag(12)).toBe("fmt ");
    expect(tag(36)).toBe("data");
    expect(view.getUint32(4, true)).toBe(bytes.length - 8); // RIFF size
    expect(view.getUint32(40, true)).toBe(bytes.length - 44); // data size
    expect(view.getUint32(24, true)).toBe(8000);
  });
});

describe("narrate", () => {
  const synth = { speak: vi.fn(), cancel: vi.fn() };

  beforeEach(() => {
    vi.useFakeTimers();
    synth.speak.mockClear();
    synth.cancel.mockClear();
    FakeUtterance.last = null;
    vi.stubGlobal("speechSynthesis", synth);
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("speaks the narration at the chosen rate, and finishes when the voice finishes", () => {
    const done = vi.fn();
    narrate(step(), { ...OPTS, rate: 1.25 }, done);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(FakeUtterance.last!.text).toBe("Subtract six from both sides.");
    expect(FakeUtterance.last!.rate).toBe(1.25);
    expect(done).not.toHaveBeenCalled();

    FakeUtterance.last!.onend!();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("calls onDone only once, however many end/error events the browser fires", () => {
    const done = vi.fn();
    narrate(step(), OPTS, done);
    const onend = FakeUtterance.last!.onend!; // keep the handler: a real engine can still deliver a late duplicate
    onend();
    onend();
    vi.advanceTimersByTime(60_000); // the watchdog must not fire it again either
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("cancel stops the voice and never calls onDone (pause / seek / close)", () => {
    const done = vi.fn();
    const cancel = narrate(step(), OPTS, done);
    synth.cancel.mockClear();
    cancel();
    expect(synth.cancel).toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(done).not.toHaveBeenCalled();
  });

  it("treats a deliberate cancel as not-an-error, but real speech errors move on", () => {
    const done = vi.fn();
    narrate(step(), OPTS, done);
    FakeUtterance.last!.onerror!({ error: "canceled" });
    FakeUtterance.last!.onerror!({ error: "interrupted" });
    expect(done).not.toHaveBeenCalled();
    FakeUtterance.last!.onerror!({ error: "synthesis-failed" });
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("does not get stuck when the browser never reports the end of speech", () => {
    const done = vi.fn();
    const text = step().narration;
    narrate(step(), OPTS, done);
    vi.advanceTimersByTime(estimateNarrationMs(text) * 2.5 + 3999);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("when muted, stays silent and paces the step by its length", () => {
    const done = vi.fn();
    const text = step().narration;
    narrate(step(), { ...OPTS, muted: true }, done);
    expect(synth.speak).not.toHaveBeenCalled();
    vi.advanceTimersByTime(estimateNarrationMs(text) - 1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("still plays (silently, with captions) on a device that cannot speak", () => {
    vi.unstubAllGlobals(); // no speechSynthesis at all
    const done = vi.fn();
    narrate(step("Hi."), OPTS, done);
    vi.advanceTimersByTime(1800);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("prefers server audio when a step has it, and finishes when the audio does", () => {
    const audio = { playbackRate: 1, onended: null as null | (() => void), onerror: null as null | (() => void), pause: vi.fn(), play: vi.fn().mockResolvedValue(undefined) };
    vi.stubGlobal("Audio", vi.fn(() => audio));
    const done = vi.fn();
    narrate(step("Hi.", "https://cdn.example.com/a.mp3"), { ...OPTS, rate: 1.5 }, done);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.playbackRate).toBe(1.5);
    expect(synth.speak).not.toHaveBeenCalled();
    audio.onended!();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("falls back to the browser voice when the audio file fails to play", async () => {
    const audio = { playbackRate: 1, onended: null, onerror: null, pause: vi.fn(), play: vi.fn().mockRejectedValue(new Error("blocked")) };
    vi.stubGlobal("Audio", vi.fn(() => audio));
    const done = vi.fn();
    narrate(step("Hi.", "https://cdn.example.com/a.mp3"), OPTS, done);
    await Promise.resolve();
    await Promise.resolve();
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
});
