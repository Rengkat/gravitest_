import { describe, expect, it } from "vitest";
import {
  boardAt,
  clampRate,
  estimateLessonMs,
  estimateNarrationMs,
  formatDuration,
  parseLesson,
  pickVoice,
  type LessonStep,
} from "../lesson";

const write = (latex: string, narration = "Next."): LessonStep => ({ narration, board: { type: "write", latex, emphasis: "normal" } });
const clear = (narration = "Let us start fresh."): LessonStep => ({ narration, board: { type: "clear" } });

const valid = {
  version: 1,
  title: "Solving 2x + 6 = 14",
  finalAnswer: "B",
  steps: [
    { narration: "We start here.", board: { type: "write", latex: "2x + 6 = 14" } },
    { narration: "Remember the rule.", board: { type: "text", text: "Do the same to both sides", emphasis: "note" } },
    { narration: "So x is four.", board: { type: "write", latex: "x = 4", emphasis: "result" } },
  ],
};

describe("parseLesson", () => {
  it("accepts a valid lesson and fills defaults", () => {
    const lesson = parseLesson(valid)!;
    expect(lesson.title).toBe("Solving 2x + 6 = 14");
    expect(lesson.finalAnswer).toBe("B");
    expect(lesson.steps).toHaveLength(3);
    expect(lesson.steps[0].board).toEqual({ type: "write", latex: "2x + 6 = 14", emphasis: "normal" });
    expect(lesson.steps[2].board).toEqual({ type: "write", latex: "x = 4", emphasis: "result" });
  });

  it("falls back to a default title and a null answer", () => {
    const lesson = parseLesson({ ...valid, title: "  ", finalAnswer: undefined })!;
    expect(lesson.title).toBe("Sabi video lesson");
    expect(lesson.finalAnswer).toBeNull();
  });

  it("only keeps http(s) audio, never other schemes", () => {
    const step = (audioUrl: unknown) => ({ narration: "Hi.", board: { type: "text", text: "a" }, audioUrl });
    const lesson = (u: unknown) => parseLesson({ steps: [step(u)] })!.steps[0].audioUrl;
    expect(lesson("https://cdn.example.com/a.mp3")).toBe("https://cdn.example.com/a.mp3");
    expect(lesson("javascript:alert(1)")).toBeNull();
    expect(lesson("data:audio/mp3;base64,AAAA")).toBeNull();
    expect(lesson(undefined)).toBeNull();
  });

  it("refuses the whole lesson if any step is unusable, rather than teaching a half-lesson", () => {
    const bad = { steps: [...valid.steps, { narration: "", board: { type: "write", latex: "x" } }] };
    expect(parseLesson(bad)).toBeNull();
    expect(parseLesson({ steps: [{ narration: "Hi.", board: { type: "video" } }] })).toBeNull();
    expect(parseLesson({ steps: [{ narration: "Hi.", board: { type: "write" } }] })).toBeNull();
  });

  it("never throws on junk", () => {
    for (const junk of [null, undefined, 42, "x", [], {}, { steps: [] }, { steps: "no" }, { steps: [null] }]) {
      expect(parseLesson(junk)).toBeNull();
    }
  });
});

describe("boardAt", () => {
  const steps = [write("a"), write("b"), clear(), write("c"), write("d")];

  it("builds the board up one line per step, keyed by the step that wrote it", () => {
    expect(boardAt(steps, 0).map((l) => l.id)).toEqual([0]);
    expect(boardAt(steps, 1).map((l) => l.id)).toEqual([0, 1]);
  });

  it("wipes the board at a clear step, and only what came after it remains", () => {
    expect(boardAt(steps, 2)).toEqual([]);
    expect(boardAt(steps, 3).map((l) => l.id)).toEqual([3]);
    expect(boardAt(steps, 4).map((l) => l.id)).toEqual([3, 4]);
  });

  it("is the same whether you play to a step or seek straight to it, and clamps out-of-range indexes", () => {
    expect(boardAt(steps, 99)).toEqual(boardAt(steps, 4));
    expect(boardAt(steps, -1)).toEqual([]);
  });
});

describe("timing", () => {
  it("scales narration time with word count, with a floor, and speeds up with the rate", () => {
    expect(estimateNarrationMs("Hi.")).toBe(1800);
    const long = "one two three four five six seven eight nine ten";
    expect(estimateNarrationMs(long)).toBe(3800);
    expect(estimateNarrationMs(long, 2)).toBe(1900);
  });

  it("clamps silly rates", () => {
    expect(clampRate(0)).toBe(0.5);
    expect(clampRate(10)).toBe(2);
    expect(clampRate(NaN)).toBe(1);
    expect(clampRate(1.25)).toBe(1.25);
  });

  it("estimates a whole lesson, faster at higher speed", () => {
    const steps = [write("a", "one two three four five six seven eight nine ten"), write("b", "Hi.")];
    expect(estimateLessonMs(steps, 2)).toBeLessThan(estimateLessonMs(steps, 1));
  });

  it("formats durations as m:ss", () => {
    expect(formatDuration(95000)).toBe("1:35");
    expect(formatDuration(5000)).toBe("0:05");
    expect(formatDuration(-1)).toBe("0:00");
  });
});

describe("pickVoice", () => {
  const v = (name: string, lang: string) => ({ name, lang });

  it("prefers Nigerian English, then British, then American", () => {
    expect(pickVoice([v("A", "en-US"), v("B", "en-GB"), v("C", "en-NG")])?.name).toBe("C");
    expect(pickVoice([v("A", "en-US"), v("B", "en-GB")])?.name).toBe("B");
  });

  it("prefers the natural-sounding voice within the same accent", () => {
    expect(pickVoice([v("Basic", "en-GB"), v("Google UK English Female", "en-GB")])?.name).toBe("Google UK English Female");
  });

  it("ignores non-English voices, and returns null when there is nothing suitable", () => {
    expect(pickVoice([v("Amelie", "fr-FR")])).toBeNull();
    expect(pickVoice([])).toBeNull();
  });
});
