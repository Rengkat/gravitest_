"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Clapperboard, Lock, RefreshCw, X } from "lucide-react";
import { videoFailure, type VideoFailure, type VideoLessonResult } from "@/lib/api/aiVideo";
import { accessErrorDecision, parseAccessError, type AccessError } from "@/lib/billing/errors";
import { UpgradePrompt } from "@/Components/billing/FeatureGate";
import MathText from "@/Components/content/MathText";
import QuestionImage from "@/Components/content/QuestionImage";
import type { Lesson } from "@/lib/video/lesson";
import LessonPlayer from "./LessonPlayer";
import { useDialog } from "./useDialog";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; lesson: Lesson }
  | { status: "error"; failure: VideoFailure }
  | { status: "locked"; access: AccessError };

/** Survives closing/reopening the dialog for ONE question (owned by the button). */
export interface VideoCache {
  lesson?: Lesson;
}

interface SabiVideoModalProps {
  questionText: string;
  imageUrl?: string;
  /** Fetches the lesson for ONE question. Must be bound to that question. */
  request: () => Promise<VideoLessonResult>;
  cache: VideoCache;
  onClose: () => void;
}

// A first-time lesson is written by the AI, which can take a while; after that it is cached for everyone.
const SLOW_AFTER_MS = 4000;

export default function SabiVideoModal({ questionText, imageUrl, request, cache, onClose }: SabiVideoModalProps) {
  const titleId = useId();
  const { panelRef, onKeyDown } = useDialog(onClose);
  const inFlight = useRef(false);
  const [slow, setSlow] = useState(false);
  const [state, setState] = useState<LoadState>(cache.lesson ? { status: "ready", lesson: cache.lesson } : { status: "loading" });

  const load = useCallback(() => {
    if (inFlight.current) return; // repeated clicks never duplicate a request
    inFlight.current = true;
    setState({ status: "loading" });
    request()
      .then(({ lesson }) => {
        cache.lesson = lesson;
        setState({ status: "ready", lesson });
      })
      .catch((err) => {
        const access = parseAccessError(err);
        // Billing/limit gates have their own upgrade UI; everything else is classified (locked / retryable / not).
        setState(access ? { status: "locked", access } : { status: "error", failure: videoFailure(err) });
      })
      .finally(() => {
        inFlight.current = false;
      });
  }, [request, cache]);

  useEffect(() => {
    if (!cache.lesson) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (state.status !== "loading") {
      setSlow(false);
      return;
    }
    const t = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [state.status]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-2 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl outline-none sm:max-h-[92vh] sm:w-[92vw]">
        <header className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 sm:px-6 sm:py-4">
          <h2 id={titleId} className="flex min-w-0 items-center gap-2 text-base font-bold text-gray-900 sm:text-lg">
            <Clapperboard size={18} className="shrink-0 text-green-700" aria-hidden="true" />
            Sabi Video
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video lesson"
            className="shrink-0 rounded-lg p-2 text-gray-600 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-700">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div aria-busy={state.status === "loading"} className="min-h-[220px] flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <details open={!!imageUrl} className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:p-4" data-testid="video-question">
            <summary className="cursor-pointer select-none text-[13px] font-semibold text-gray-700">The question</summary>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
              {imageUrl && (
                <div className="shrink-0">
                  <QuestionImage src={imageUrl} alt="The question diagram Sabi is teaching from" size="compact" />
                </div>
              )}
              <MathText text={questionText} className="block min-w-0 flex-1 !text-[13.5px] !leading-relaxed !text-gray-700" />
            </div>
          </details>

          {state.status === "loading" && (
            <div role="status" className="space-y-3">
              <div className="flex min-h-[260px] flex-col justify-center gap-4 rounded-xl border-[5px] border-[#6b4a2b] bg-[#17331f] px-8 sm:aspect-video">
                {[60, 85, 45].map((w, i) => (
                  <div key={i} className="h-5 animate-pulse rounded bg-[#f4f1e8]/15" style={{ width: `${w}%`, animationDelay: `${i * 150}ms` }} />
                ))}
              </div>
              <p className="text-center text-sm font-medium text-green-800">Sabi is getting the board ready…</p>
              {slow && (
                <p className="text-center text-[13px] text-gray-500">
                  First time for this question, so Sabi is writing the lesson now — about 10 to 20 seconds. After this it opens instantly.
                </p>
              )}
            </div>
          )}

          {state.status === "locked" && (
            <UpgradePrompt decision={accessErrorDecision(state.access)} upgradeHref="/dashboard/billing" featureLabel="Sabi Video" />
          )}

          {state.status === "error" && state.failure.locked && (
            <div role="status" className="mx-auto max-w-md rounded-xl border border-amber-300 bg-amber-50 p-5 text-center">
              <Lock size={22} className="mx-auto mb-2 text-amber-700" aria-hidden="true" />
              <p className="mb-1 text-sm font-semibold text-amber-900">{state.failure.message}</p>
              {state.failure.code === "attempt_first" && (
                <>
                  <p className="mb-3 text-[13px] text-amber-800">Once you have answered it, ask Sabi again.</p>
                  <button
                    type="button"
                    onClick={load}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700">
                    <RefreshCw size={14} aria-hidden="true" /> I&apos;ve answered — check again
                  </button>
                </>
              )}
            </div>
          )}

          {state.status === "error" && !state.failure.locked && (
            <div role="alert" className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-5 text-center">
              <AlertTriangle size={22} className="mx-auto mb-2 text-red-600" aria-hidden="true" />
              <p className="mb-3 text-sm text-red-700">{state.failure.message}</p>
              {state.failure.retryable ? (
                <button
                  type="button"
                  onClick={load}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700">
                  <RefreshCw size={14} aria-hidden="true" /> Try again
                </button>
              ) : (
                <p className="text-[12px] text-red-700/80">This can&apos;t be fixed by retrying — please tell your teacher or support.</p>
              )}
            </div>
          )}

          {state.status === "ready" && (
            <>
              <LessonPlayer lesson={state.lesson} />
              <p className="mt-5 border-t border-gray-200 pt-3 text-xs text-gray-500">
                AI-generated lesson, checked against this question&apos;s official answer. It can still make mistakes — if it ever
                disagrees with your textbook or teacher, trust them.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
