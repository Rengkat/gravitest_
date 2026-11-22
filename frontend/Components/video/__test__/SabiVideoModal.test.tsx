import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError } from "axios";
import { beforeEach, describe, expect, test, vi } from "vitest";
import SabiVideoModal from "../SabiVideoModal";
import SabiVideoButton from "../SabiVideoButton";
import { videoFailure } from "@/lib/api/aiVideo";
import type { Lesson } from "@/lib/video/lesson";

const lesson: Lesson = {
  version: 1,
  title: "Solving 2x + 6 = 14",
  finalAnswer: "B",
  steps: [
    { narration: "We start with the equation.", board: { type: "write", latex: "2x + 6 = 14", emphasis: "normal" } },
    { narration: "Subtract six from both sides.", board: { type: "write", latex: "2x = 8", emphasis: "normal" } },
    { narration: "Divide by two to get four.", board: { type: "write", latex: "x = 4", emphasis: "result" } },
  ],
};

const serverError = (status: number, data: object) =>
  new AxiosError("fail", String(status), undefined, undefined, { status, data, statusText: "", headers: {}, config: {} as never });

const open = (request: () => Promise<{ lesson: Lesson; cached: boolean; usedImages: number }>, cache = {}) =>
  render(<SabiVideoModal questionText="Solve 2x + 6 = 14" request={request} cache={cache} onClose={vi.fn()} />);

describe("SabiVideoModal", () => {
  beforeEach(() => {
    // Muted so pressing Play never needs a speech engine.
    window.localStorage.setItem("sabi-video-prefs", JSON.stringify({ rate: 1, muted: true, captions: true }));
  });

  test("is a labelled modal dialog that loads the lesson and waits for Play (no surprise sound)", async () => {
    open(vi.fn().mockResolvedValue({ lesson, cached: false, usedImages: 0 }));
    const dialog = await screen.findByRole("dialog", { name: /sabi video/i });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(await screen.findByRole("button", { name: /play lesson/i })).toBeInTheDocument();
    expect(screen.getByText(/3 steps/i)).toBeInTheDocument();
  });

  test("Play starts the lesson: the first narration shows as a caption and the board writes the first line", async () => {
    open(vi.fn().mockResolvedValue({ lesson, cached: false, usedImages: 0 }));
    await userEvent.click(await screen.findByRole("button", { name: /play lesson/i }));
    expect(screen.getByTestId("caption")).toHaveTextContent("We start with the equation.");
    expect(screen.getAllByTestId("board-line")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^pause$/i })).toBeInTheDocument();
  });

  test("the whole lesson is available as a transcript", async () => {
    open(vi.fn().mockResolvedValue({ lesson, cached: false, usedImages: 0 }));
    await screen.findByRole("button", { name: /play lesson/i });
    expect(screen.getByText("Subtract six from both sides.")).toBeInTheDocument();
  });

  test("progress segments jump to a step and show the board up to it", async () => {
    open(vi.fn().mockResolvedValue({ lesson, cached: false, usedImages: 0 }));
    await userEvent.click(await screen.findByRole("button", { name: /go to step 3 of 3/i }));
    expect(screen.getAllByTestId("board-line")).toHaveLength(3);
    expect(screen.getByTestId("caption")).toHaveTextContent("Divide by two to get four.");
  });

  test("reopening a question whose lesson is cached makes no request", async () => {
    const request = vi.fn();
    open(request, { lesson });
    expect(await screen.findByRole("button", { name: /play lesson/i })).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  test("a retryable failure shows a student-safe message and Try again re-requests", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(serverError(503, { code: "ai_unavailable", retryable: true, message: "Sabi couldn't put this lesson together just now." }))
      .mockResolvedValueOnce({ lesson, cached: false, usedImages: 0 });
    open(request);
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't put this lesson together/i);
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("button", { name: /play lesson/i })).toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(2);
  });

  test("not-attempted-yet is a closed door, not an error, with a way to check again", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(serverError(403, { code: "attempt_first", message: "Try the question first." }))
      .mockResolvedValueOnce({ lesson, cached: false, usedImages: 0 });
    open(request);
    expect(await screen.findByText("Try the question first.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /i've answered/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /play lesson/i })).toBeInTheDocument());
  });
});

describe("SabiVideoButton", () => {
  test("renders nothing for a question with no id, and opens the dialog otherwise", async () => {
    const { container, rerender } = render(<SabiVideoButton questionId={undefined} questionText="Q?" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<SabiVideoButton questionId="q-1" questionText="Q?" />);
    expect(screen.getByRole("button", { name: /sabi video/i })).toBeInTheDocument();
  });
});

describe("videoFailure", () => {
  test("never leaks provider text from a server error without a code", () => {
    const f = videoFailure(serverError(500, { message: "groq 429 secret" }));
    expect(f.message).not.toMatch(/groq/);
    expect(f.retryable).toBe(true);
  });

  test("flags the two deliberate closures as locked, not retryable", () => {
    for (const code of ["attempt_first", "exam_in_progress"]) {
      const f = videoFailure(serverError(403, { code, message: "closed" }));
      expect(f.locked).toBe(true);
      expect(f.retryable).toBe(false);
    }
  });

  test("a dropped connection is retryable with a connection message", () => {
    const f = videoFailure(new AxiosError("Network Error"));
    expect(f.code).toBe("network");
    expect(f.retryable).toBe(true);
  });
});
