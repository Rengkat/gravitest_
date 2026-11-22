"use client";

import { useEffect, useMemo, useRef } from "react";
import { Captions, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { boardAt, estimateLessonMs, formatDuration, type Lesson } from "@/lib/video/lesson";
import Whiteboard from "./Whiteboard";
import { RATES, useLessonPlayer } from "./useLessonPlayer";

const ICON_BTN =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-800 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700";

/** Space / K play-pause, ←/→ previous/next step, M mute, C captions. Ignored while typing or on a native control. */
function isInteractive(el: EventTarget | null) {
  return el instanceof HTMLElement && !!el.closest("button, select, input, textarea, a, summary");
}

export default function LessonPlayer({ lesson }: { lesson: Lesson }) {
  const { steps } = lesson;
  const p = useLessonPlayer(steps);
  const rootRef = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => boardAt(steps, p.index), [steps, p.index]);
  const totalLabel = useMemo(() => formatDuration(estimateLessonMs(steps, p.prefs.rate)), [steps, p.prefs.rate]);
  const step = steps[p.index];

  // Keyboard shortcuts work as soon as the lesson appears.
  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if ((k === " " || k === "k") && !isInteractive(e.target)) {
      e.preventDefault();
      p.toggle();
    } else if (k === "ArrowRight" && !(e.target instanceof HTMLSelectElement)) {
      e.preventDefault();
      p.next();
    } else if (k === "ArrowLeft" && !(e.target instanceof HTMLSelectElement)) {
      e.preventDefault();
      p.prev();
    } else if (k === "m" && !isInteractive(e.target)) {
      p.setMuted(!p.prefs.muted);
    } else if (k === "c" && !isInteractive(e.target)) {
      p.setCaptions(!p.prefs.captions);
    }
  }

  const playing = p.status === "playing";

  return (
    <div ref={rootRef} tabIndex={0} onKeyDown={onKeyDown} aria-label={`Video lesson: ${lesson.title}`} className="space-y-3 outline-none">
      <h3 className="text-[15px] font-semibold text-gray-900 sm:text-base">{lesson.title}</h3>

      {/* The board */}
      <div className="relative min-h-[260px] overflow-hidden rounded-xl border-[5px] border-[#6b4a2b] bg-[#17331f] shadow-inner sm:aspect-video">
        {p.status !== "idle" && (
          <Whiteboard lines={lines} currentId={p.index} animate={playing} rate={p.prefs.rate} />
        )}

        {p.status === "idle" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#17331f] px-6 text-center">
            <button
              type="button"
              onClick={p.play}
              aria-label="Play lesson"
              className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-[#facc15] text-[#17331f] shadow-lg hover:scale-105 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white sm:h-20 sm:w-20">
              <Play size={30} className="translate-x-0.5" aria-hidden="true" />
            </button>
            <p className="text-lg font-semibold text-[#f4f1e8]">Watch Sabi solve it</p>
            <p className="text-[13px] text-[#bfe3c8]">
              {steps.length} steps · about {totalLabel} ·{" "}
              {p.speechSupported ? "turn your sound on" : "this device can't speak aloud, so you'll get captions"}
            </p>
          </div>
        )}

        {p.status === "ended" && (
          <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#17331f]/90 px-6 text-center">
            <p className="text-lg font-semibold text-[#f4f1e8]">That&apos;s the lesson!</p>
            {lesson.finalAnswer && (
              <p className="rounded-lg border-2 border-[#facc15] bg-[#facc15]/10 px-4 py-2 text-base font-semibold text-[#fde68a]">
                Answer: {lesson.finalAnswer}
              </p>
            )}
            <button
              type="button"
              onClick={p.replay}
              className="inline-flex items-center gap-2 rounded-lg bg-[#facc15] px-5 py-2.5 text-sm font-bold text-[#17331f] hover:bg-[#fde047] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              <RotateCcw size={16} aria-hidden="true" /> Watch again
            </button>
          </div>
        )}
      </div>

      {/* Captions: always the sentence being spoken, so the lesson works with the sound off. */}
      <p
        data-testid="caption"
        className={`min-h-[3.25rem] rounded-lg bg-gray-900 px-4 py-2.5 text-center text-[15px] leading-snug text-white ${
          p.prefs.captions && p.status !== "idle" ? "" : "invisible"
        }`}>
        {step.narration}
      </p>

      {/* Progress: one segment per step; click to jump. */}
      <div role="group" aria-label="Lesson progress" className="flex items-center gap-1">
        {steps.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => p.goTo(i)}
            aria-label={`Go to step ${i + 1} of ${steps.length}`}
            aria-current={i === p.index && p.status !== "idle" ? "step" : undefined}
            className="group flex h-6 flex-1 items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700">
            <span
              className={`h-1.5 w-full rounded-full transition-colors group-hover:h-2.5 ${
                p.status === "idle" ? "bg-gray-300" : i < p.index || p.status === "ended" ? "bg-green-700" : i === p.index ? "bg-green-500" : "bg-gray-300"
              }`}
            />
          </button>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={p.toggle} aria-label={playing ? "Pause" : "Play"} className={`${ICON_BTN} !bg-green-800 !text-white hover:!bg-green-700 !border-green-800`}>
          {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} className="translate-x-px" aria-hidden="true" />}
        </button>
        <button type="button" onClick={p.prev} disabled={p.index === 0 || p.status === "idle"} aria-label="Previous step" className={ICON_BTN}>
          <SkipBack size={18} aria-hidden="true" />
        </button>
        <button type="button" onClick={p.next} disabled={p.index >= steps.length - 1 || p.status === "idle"} aria-label="Next step" className={ICON_BTN}>
          <SkipForward size={18} aria-hidden="true" />
        </button>
        <button type="button" onClick={p.replay} aria-label="Replay from the start" className={ICON_BTN}>
          <RotateCcw size={18} aria-hidden="true" />
        </button>

        <span className="ml-1 text-[13px] tabular-nums text-gray-600" aria-live="off">
          Step {p.status === "idle" ? 0 : p.index + 1} / {steps.length}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => p.setCaptions(!p.prefs.captions)}
            aria-pressed={p.prefs.captions}
            aria-label="Captions"
            className={`${ICON_BTN} ${p.prefs.captions ? "!border-green-700 !bg-green-50 !text-green-900" : ""}`}>
            <Captions size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => p.setMuted(!p.prefs.muted)}
            aria-pressed={p.prefs.muted}
            aria-label={p.prefs.muted ? "Unmute narration" : "Mute narration"}
            className={ICON_BTN}>
            {p.prefs.muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>
          <select
            aria-label="Playback speed"
            value={p.prefs.rate}
            onChange={(e) => p.setRate(Number(e.target.value))}
            className="h-11 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700">
            {RATES.map((r) => (
              <option key={r} value={r}>
                {r}×
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* The accessible, copyable equivalent of the whole lesson. */}
      <details className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-700">
        <summary className="cursor-pointer select-none py-1 font-semibold text-gray-800">Read the lesson (transcript)</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5">
          {steps.map((s, i) => (
            <li key={i} aria-current={i === p.index && p.status !== "idle" ? "step" : undefined} className={i === p.index && p.status !== "idle" ? "font-semibold text-gray-900" : ""}>
              {s.narration}
            </li>
          ))}
        </ol>
      </details>

      <p className="text-[12px] text-gray-500">
        Shortcuts: Space play/pause · ← → step · M mute · C captions
      </p>
    </div>
  );
}
