import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import AIResultPanel from "../components/AIResultPanel";
import type { AIResult } from "@/types/examsTypes";

const elaborate = vi.fn();
vi.mock("@/lib/api/aiScoring", () => ({ elaborateEssayScore: (...a: unknown[]) => elaborate(...a) }));
const explainQuestion = vi.fn();
vi.mock("@/lib/api/aiExplain", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api/aiExplain")>("@/lib/api/aiExplain")),
  explainMcqQuestion: (...a: unknown[]) => explainQuestion(...a),
}));
vi.mock("@/Components/video/SabiVideoButton", () => ({
  default: ({ questionId }: { questionId?: string | null }) =>
    questionId ? <button type="button">Sabi Video</button> : null,
}));

const result: AIResult = {
  id: "score-1",
  score: 3,
  maxScore: 4,
  feedback: "Good attempt.",
  strengths: ["Clear working"],
  improvements: ["Add units"],
  showSolution: false,
};

const renderPanel = (over: Partial<React.ComponentProps<typeof AIResultPanel>> = {}) =>
  render(<AIResultPanel result={result} onToggleSolution={vi.fn()} questionText="(a) Explain F=ma" {...over} />);

beforeEach(() => {
  elaborate.mockReset();
  explainQuestion.mockReset();
});

describe("AIResultPanel", () => {
  test("shows the score, feedback, strengths and weaknesses/improvements", () => {
    renderPanel();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Good attempt.")).toBeInTheDocument();
    expect(screen.getByText("Clear working")).toBeInTheDocument();
    expect(screen.getByText("Add units")).toBeInTheDocument();
    expect(screen.getByText(/weaknesses & how to improve/i)).toBeInTheDocument();
  });

  test("always labels the grade as an automated estimate, never teacher-verified", () => {
    renderPanel();
    expect(screen.getByText(/automated estimate/i)).toBeInTheDocument();
  });

  test("flags low-confidence grades for review", () => {
    renderPanel({ result: { ...result, needsReview: true } });
    expect(screen.getByText(/flagged for review/i)).toBeInTheDocument();
  });

  test("shows the stored explanation when present", () => {
    renderPanel({ result: { ...result, explanation: "Because force equals mass times acceleration." } });
    expect(screen.getByText(/force equals mass times acceleration/i)).toBeInTheDocument();
  });

  test("no Sabi explain button when there is neither a score id nor a question", () => {
    renderPanel({ result: { ...result, id: undefined } });
    expect(screen.queryByRole("button", { name: /explain (more )?with sabi/i })).not.toBeInTheDocument();
  });

  test("Explain with Sabi opens a labelled dialog and requests ONE explanation bound to THIS score", async () => {
    elaborate.mockResolvedValue({ detailedFeedback: "## Simple\n\nStep **one**." });
    renderPanel();
    await userEvent.click(screen.getByRole("button", { name: /explain (more )?with sabi/i }));
    const dialog = await screen.findByRole("dialog", { name: /sabi-ai explains/i });
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(elaborate).toHaveBeenCalledWith("score-1"));
    // rendered as Markdown, not literal syntax
    expect(await screen.findByRole("heading", { name: "Simple" })).toBeInTheDocument();
    expect(screen.queryByText(/##/)).not.toBeInTheDocument();
  });

  test("a failed request shows an error with Try again, and retry works", async () => {
    elaborate.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({ detailedFeedback: "Recovered." });
    renderPanel();
    await userEvent.click(screen.getByRole("button", { name: /explain (more )?with sabi/i }));
    await userEvent.click(await screen.findByRole("button", { name: /try again/i }));
    expect(await screen.findByText("Recovered.")).toBeInTheDocument();
  });

  test("the model answer from the database is shown straight away, like an MCQ result — no toggle to open", () => {
    renderPanel({ modelAnswer: "42" });
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /(show|hide) model answer/i })).not.toBeInTheDocument();
  });

  test("says so when no model answer is stored, and still offers Explain with Sabi", () => {
    renderPanel({ questionId: "q-1" });
    expect(screen.getByText(/no model answer is stored/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /explain with sabi/i })).toBeInTheDocument();
  });

  test("offers Sabi Video next to Explain with Sabi, for the question", () => {
    renderPanel({ questionId: "q-1", modelAnswer: "42" });
    expect(screen.getByRole("button", { name: /sabi video/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /explain (more )?with sabi/i })).toBeInTheDocument();
  });

  test("a part with no score row can still ask Sabi to explain the QUESTION", async () => {
    explainQuestion.mockResolvedValue({ explanation: "The answer is **42** because…" });
    renderPanel({ questionId: "q-1", modelAnswer: "42", result: { ...result, id: undefined } });
    await userEvent.click(screen.getByRole("button", { name: /explain (more )?with sabi/i }));
    await waitFor(() => expect(explainQuestion).toHaveBeenCalledWith("q-1", undefined, undefined, undefined));
    expect(elaborate).not.toHaveBeenCalled();
  });

  test("Explain for part (b) is asked about part (b) ONLY — the part path is sent, so it can't start from part (a)", async () => {
    explainQuestion.mockResolvedValue({ explanation: "Part b explained." });
    renderPanel({ questionId: "q-1", partPath: "(b)", modelAnswer: "x", result: { ...result, id: undefined } });
    await userEvent.click(screen.getByRole("button", { name: /explain (more )?with sabi/i }));
    await waitFor(() => expect(explainQuestion).toHaveBeenCalledWith("q-1", undefined, undefined, "(b)"));
  });

  test("a part's own model answer is titled for that part and laid out one step per line", () => {
    renderPanel({
      partPath: "(b)",
      modelAnswer: "(b) Let x be the age. Then x = 35. So Sesay is 35.",
      result: { ...result, modelAnswerScope: "part" },
    });
    expect(screen.getByText(/model answer — \(b\)/i)).toBeInTheDocument();
    expect(screen.getByText(/then x = 35\./i)).toBeInTheDocument();
    expect(screen.queryByText(/isn.t split by part/i)).not.toBeInTheDocument();
  });

  test("when the scheme could not be split by part it says so, instead of passing it off as this part's answer", () => {
    renderPanel({
      partPath: "(b)",
      modelAnswer: "Use Pythagoras. Then solve the equations.",
      result: { ...result, modelAnswerScope: "question" },
    });
    expect(screen.getByText(/mark scheme \(whole question\)/i)).toBeInTheDocument();
    expect(screen.getByText(/isn.t split by part/i)).toBeInTheDocument();
  });
});
