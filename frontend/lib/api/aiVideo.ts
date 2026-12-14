import { isAxiosError } from "axios";
import { apiClient } from "./client";
import { parseLesson, type Lesson } from "@/lib/video/lesson";

export interface VideoLessonResult {
  lesson: Lesson;
  cached: boolean;
  /** How many question images Sabi actually looked at when writing the lesson. */
  usedImages: number;
}

/** The server answered, but not with a lesson this player can act out. */
export class InvalidLessonError extends Error {
  constructor() {
    super("The lesson data was not in a playable format.");
    this.name = "InvalidLessonError";
  }
}

/** One request per question (or per sub-question when `partPath` is given); the server caches the lesson for every student after the first. */
export async function fetchVideoLesson(questionId: string, partPath?: string): Promise<VideoLessonResult> {
  const { data } = await apiClient.post<{ lesson?: unknown; cached?: boolean; usedImages?: number }>("/ai/video/lesson", {
    questionId,
    partPath: partPath || undefined,
  });
  const lesson = parseLesson(data?.lesson);
  if (!lesson) throw new InvalidLessonError();
  return { lesson, cached: !!data.cached, usedImages: Number(data.usedImages) || 0 };
}

/* ─── Failure classification (same contract as AI Explain) ─────────────── */

export interface VideoFailure {
  /** Stable server code, e.g. attempt_first, exam_in_progress, image_unreachable, ai_unavailable. */
  code: string | null;
  /** Always safe to show a student: never a raw provider/stack message. */
  message: string;
  retryable: boolean;
  /** Deliberately closed (not attempted yet / exam running) — not an error to "retry". */
  locked: boolean;
}

const GENERIC = "Sabi couldn't prepare this video just now. Please try again.";

export function videoFailure(err: unknown): VideoFailure {
  if (err instanceof InvalidLessonError) {
    return { code: "invalid_lesson", message: "This lesson can't be played right now. Please tell your teacher or support.", retryable: false, locked: false };
  }
  if (!isAxiosError(err)) return { code: null, message: GENERIC, retryable: true, locked: false };
  if (!err.response) {
    return { code: "network", message: "Couldn't reach Sabi. Check your connection and try again.", retryable: true, locked: false };
  }
  const status = err.response.status;
  const data = (err.response.data ?? {}) as { code?: string; message?: unknown; retryable?: boolean };
  const code = typeof data.code === "string" ? data.code : null;
  const locked = code === "attempt_first" || code === "exam_in_progress";
  const message = typeof data.message === "string" && data.message.trim() ? data.message : GENERIC;

  // Server errors without one of our codes may carry provider text — never show that.
  if (status >= 500 && !code) return { code, message: GENERIC, retryable: true, locked: false };

  return {
    code,
    message,
    locked,
    retryable: locked ? false : typeof data.retryable === "boolean" ? data.retryable : status >= 500 || status === 429,
  };
}
