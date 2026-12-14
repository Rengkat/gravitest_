"use client";

import { useCallback, useRef, useState } from "react";
import { Clapperboard } from "lucide-react";
import { fetchVideoLesson } from "@/lib/api/aiVideo";
import SabiVideoModal, { type VideoCache } from "./SabiVideoModal";

interface SabiVideoButtonProps {
  /** The question this button belongs to. A lesson is per question, so a missing id means no button. */
  questionId: string | null | undefined;
  /** Theory/practical: the ONE sub-question (its path, e.g. "(b)") this lesson is about. Omit for a whole question. */
  partPath?: string;
  /** Shown as context inside the dialog. */
  questionText: string;
  imageUrl?: string;
  label?: string;
  className?: string;
}

/**
 * "Sabi Video" — the animated whiteboard lesson for a question, next to "Explain with Sabi". Each
 * instance owns its own open state and cached lesson, so every question is fully independent. Whether the
 * student's plan includes it is decided by the server (Admin → Billing → Feature access); a student
 * without access sees the upgrade prompt inside the dialog, like every other AI feature.
 */
export default function SabiVideoButton({ questionId, partPath, questionText, imageUrl, label = "Sabi Video", className }: SabiVideoButtonProps) {
  const [open, setOpen] = useState(false);
  const cache = useRef<VideoCache>({});
  const request = useCallback(() => {
    if (!questionId) return Promise.reject(new Error("This question has no video lesson."));
    return fetchVideoLesson(questionId, partPath);
  }, [questionId, partPath]);

  if (!questionId) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={
          className ??
          "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-[13px] font-semibold text-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
        }>
        <Clapperboard size={14} aria-hidden="true" />
        {label}
      </button>
      {open && <SabiVideoModal questionText={questionText} imageUrl={imageUrl} request={request} cache={cache.current} onClose={() => setOpen(false)} />}
    </>
  );
}
