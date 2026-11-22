import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { LessonStep } from "@/lib/video/lesson";
import { useLessonPlayer } from "../useLessonPlayer";

const STEP_MS = 1800 + 450; // a one-word narration (the 1.8s floor) plus the pause before the next step

const steps: LessonStep[] = ["One.", "Two.", "Three."].map((narration, i) => ({
  narration,
  board: { type: "write", latex: `x_${i}`, emphasis: "normal" },
}));

const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("useLessonPlayer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Muted: the lesson is paced by a silent timer, so no speech engine is needed in tests.
    window.localStorage.setItem("sabi-video-prefs", JSON.stringify({ rate: 1, muted: true, captions: true }));
  });
  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  test("starts idle on the first step and does nothing until Play", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    expect(result.current.status).toBe("idle");
    expect(result.current.index).toBe(0);
    tick(60_000);
    expect(result.current.index).toBe(0);
  });

  test("plays through every step in order and ends on the last", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    act(() => result.current.play());
    expect(result.current.status).toBe("playing");
    tick(STEP_MS);
    expect(result.current.index).toBe(1);
    tick(STEP_MS);
    expect(result.current.index).toBe(2);
    tick(STEP_MS);
    expect(result.current.status).toBe("ended");
    expect(result.current.index).toBe(2);
  });

  test("pause freezes the lesson and resume carries on from the same step", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    act(() => result.current.play());
    tick(STEP_MS);
    act(() => result.current.pause());
    tick(60_000);
    expect(result.current.status).toBe("paused");
    expect(result.current.index).toBe(1);
    act(() => result.current.play());
    tick(STEP_MS);
    expect(result.current.index).toBe(2);
  });

  test("seeking from the poster shows that step, paused, without auto-starting", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    act(() => result.current.goTo(2));
    expect(result.current.index).toBe(2);
    expect(result.current.status).toBe("paused");
    tick(60_000);
    expect(result.current.index).toBe(2);
  });

  test("seeking while playing keeps playing from the new step, and clamps to the lesson", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    act(() => result.current.play());
    act(() => result.current.goTo(99));
    expect(result.current.index).toBe(2);
    expect(result.current.status).toBe("playing");
    act(() => result.current.goTo(-5));
    expect(result.current.index).toBe(0);
  });

  test("replay restarts from the first step after the lesson has ended", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    act(() => result.current.play());
    // One step at a time: each step's timer is only scheduled after React re-renders for the previous one.
    for (let i = 0; i < 3; i++) tick(STEP_MS);
    expect(result.current.status).toBe("ended");
    act(() => result.current.replay());
    expect(result.current.index).toBe(0);
    expect(result.current.status).toBe("playing");
  });

  test("a faster speed shortens each step", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    act(() => result.current.setRate(2));
    act(() => result.current.play());
    tick(STEP_MS / 2);
    expect(result.current.index).toBe(1);
  });

  test("speed, mute and captions are remembered for the next lesson", () => {
    const { result } = renderHook(() => useLessonPlayer(steps));
    act(() => result.current.setRate(1.5));
    act(() => result.current.setCaptions(false));
    expect(JSON.parse(window.localStorage.getItem("sabi-video-prefs")!)).toEqual({ rate: 1.5, muted: true, captions: false });
    const again = renderHook(() => useLessonPlayer(steps));
    expect(again.result.current.prefs.rate).toBe(1.5);
    expect(again.result.current.prefs.captions).toBe(false);
  });
});
