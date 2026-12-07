import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WordConnectLevel, WordConnectSubmitResponse } from "@/lib/api/games";

const api = vi.hoisted(() => ({
  getWordConnectSubjects: vi.fn(),
  getWordConnectConfig: vi.fn(),
  startWordConnectSession: vi.fn(),
  submitWordConnectWord: vi.fn(),
  quitWordConnectSession: vi.fn(),
}));
vi.mock("@/lib/api/games", () => api);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const play = vi.hoisted(() => vi.fn());
vi.mock("@/lib/hooks/useGameSound", () => ({
  useGameSound: () => ({ play, unlock: vi.fn(), muted: false, toggleMute: vi.fn(), soundAllowed: true }),
}));

import WordConnectGame from "./WordConnectGame";

// Puzzle: CAT across at (0,0); TEN down at (0,2) — they cross on T.
const words = (solvedCat: boolean) => [
  { index: 0, dir: "h" as const, row: 0, col: 0, length: 3, clue: "A pet that purrs", solved: solvedCat, letters: solvedCat ? "CAT" : undefined },
  { index: 1, dir: "v" as const, row: 0, col: 2, length: 3, clue: "One more than nine", solved: false },
];
const level = (over: Partial<WordConnectLevel>): WordConnectLevel => ({
  levelNumber: 1,
  totalLevels: 1,
  subjectKey: "physics",
  subjectName: "Physics",
  difficulty: "easy",
  words: words(false),
  tiles: ["C", "A", "T", "X", "Q", "Z", "K", "M"],
  activeWordIndex: 0,
  lives: 3,
  maxLives: 3,
  cash: 0,
  ...over,
});

const ok = (over: Partial<WordConnectSubmitResponse>): WordConnectSubmitResponse => ({
  isCorrect: true,
  earned: 700,
  cash: 700,
  lives: 3,
  levelComplete: false,
  levelCleared: false,
  sessionFinished: false,
  level: null,
  ...over,
});

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <WordConnectGame />
    </QueryClientProvider>,
  );
}

const tile = (letter: string) => {
  const el = Array.from(document.querySelectorAll<HTMLElement>("[data-tile]")).find(
    (t) => t.textContent === letter && !t.classList.contains("used"),
  );
  if (!el) throw new Error(`no free tile ${letter}`);
  return el;
};

async function spell(letters: string) {
  for (const l of letters) {
    await act(async () => {
      fireEvent.click(tile(l));
    });
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getWordConnectConfig.mockResolvedValue({
    status: "active", livesPerLevel: 3, baseReward: 500, perfectBonus: 200, levelsPerGame: 1, leaderboardEnabled: true,
  });
  api.getWordConnectSubjects.mockResolvedValue([
    { subjectKey: "physics", subjectName: "Physics", icon: "⚡", color: "#6ec6ff", puzzleCount: 41, levelsPerGame: 1, puzzlesDiscovered: 3, bestScore: 1400 },
  ]);
  api.quitWordConnectSession.mockResolvedValue({ cash: 0, xpEarned: 0 });
});

describe("WordConnectGame", () => {
  it("shows the real subjects with live rules and the player's progress", async () => {
    mount();
    expect(await screen.findByText("Physics")).toBeTruthy();
    expect(screen.getByText("3/41 puzzles seen")).toBeTruthy();
    expect(screen.getByText("Best ₦1,400")).toBeTruthy();
    expect(screen.getByText(/1 levels · 3 hearts each · ₦500 per word/)).toBeTruthy();
  });

  it("plays a full game: correct word, wrong word, finish, play again", async () => {
    api.startWordConnectSession.mockResolvedValue({ sessionId: "s1", level: level({}) });
    mount();
    fireEvent.click(await screen.findByText("Physics"));
    await screen.findByText("A pet that purrs");
    expect(play).toHaveBeenCalledWith("start");
    expect(document.querySelectorAll(".lv").length).toBe(3);
    expect(document.querySelectorAll(".clue-dash").length).toBe(3);

    // ── word 1 (correct) ──
    api.submitWordConnectWord.mockResolvedValueOnce(
      ok({ level: level({ words: words(true), activeWordIndex: 1, tiles: ["T", "E", "N", "B", "R", "J", "W", "D"], cash: 700 }) }),
    );
    await spell("CAT");
    await waitFor(() => expect(api.submitWordConnectWord).toHaveBeenCalledWith("s1", 0, "CAT"), { timeout: 3000 });
    expect(play).toHaveBeenCalledWith("tap", 0);
    await screen.findByText("One more than nine", undefined, { timeout: 4000 });
    expect(play).toHaveBeenCalledWith("correct");
    expect(play).toHaveBeenCalledWith("coin");
    // solved letters are now permanent green tiles; the crossing T is shared
    const solved = Array.from(document.querySelectorAll(".tf")).map((e) => e.textContent).join("");
    expect(solved).toBe("CAT");
    await waitFor(() => expect(screen.getByText("700")).toBeTruthy(), { timeout: 3000 });

    // ── word 2 (wrong first) ──
    api.submitWordConnectWord.mockResolvedValueOnce(
      ok({
        isCorrect: false, earned: 0, cash: 700, lives: 2,
        level: level({ words: words(true), activeWordIndex: 1, tiles: ["N", "E", "T", "B", "R", "J", "W", "D"], lives: 2, cash: 700 }),
      }),
    );
    await spell("NET");
    await waitFor(() => expect(api.submitWordConnectWord).toHaveBeenLastCalledWith("s1", 1, "NET"), { timeout: 3000 });
    await waitFor(() => expect(document.querySelectorAll(".lv.lost").length).toBe(1), { timeout: 3000 });
    expect(play).toHaveBeenCalledWith("wrong");
    await waitFor(() => expect(play).toHaveBeenCalledWith("lifeLost"));
    // letters were cleared and tiles are usable again
    await waitFor(() => expect(document.querySelectorAll(".lt.used").length).toBe(0), { timeout: 3000 });

    // ── word 2 (correct, finishes the game) ──
    api.submitWordConnectWord.mockResolvedValueOnce(
      ok({ earned: 500, cash: 1200, lives: 2, levelComplete: true, levelCleared: true, sessionFinished: true, level: null, xpEarned: 12, totals: { totalWordsSolved: 2, levelsCleared: 1 } }),
    );
    await spell("TEN");
    const dialog = await screen.findByRole("dialog", { hidden: true }, { timeout: 5000 });
    await waitFor(() => expect(within(dialog).getByText("LEVEL CLEAR!")).toBeTruthy(), { timeout: 5000 });
    expect(within(dialog).getByText("+₦1,200 earned!")).toBeTruthy();
    expect(within(dialog).getByText("+12 XP earned")).toBeTruthy();
    expect(play).toHaveBeenCalledWith("victory");

    fireEvent.click(within(dialog).getByText("Play Again"));
    await screen.findByText("Choose your subject — fill the wooden board!");
    expect(api.quitWordConnectSession).not.toHaveBeenCalled(); // finished games aren't "quit"
  }, 30000);

  it("ends a level when the hearts run out and reveals the word", async () => {
    api.startWordConnectSession.mockResolvedValue({
      sessionId: "s2",
      level: level({ totalLevels: 2, lives: 1 }),
    });
    mount();
    fireEvent.click(await screen.findByText("Physics"));
    await screen.findByText("A pet that purrs");
    api.submitWordConnectWord.mockResolvedValueOnce(
      ok({
        isCorrect: false, earned: 0, cash: 0, lives: 0, levelComplete: true, levelCleared: false,
        revealed: { index: 0, letters: "CAT" },
        level: level({ levelNumber: 2, totalLevels: 2, words: words(false) }),
      }),
    );
    await spell("ACT");
    const dialog = await screen.findByRole("dialog", { hidden: true }, { timeout: 5000 });
    await waitFor(() => expect(within(dialog).getByText("LEVEL DONE")).toBeTruthy(), { timeout: 5000 });
    expect(within(dialog).getByText("No coins this round")).toBeTruthy();
    expect(play).toHaveBeenCalledWith("levelFail");
    // the missed word is shown on the board
    expect(Array.from(document.querySelectorAll(".tf.correct")).map((e) => e.textContent).join("")).toBe("CAT");
    fireEvent.click(within(dialog).getByText("Continue →"));
    await waitFor(() => expect(screen.getByText(/Level 2 \/ 2/)).toBeTruthy());
  }, 30000);

  it("Back during a game quits the session so progress is kept", async () => {
    api.startWordConnectSession.mockResolvedValue({ sessionId: "s3", level: level({}) });
    mount();
    fireEvent.click(await screen.findByText("Physics"));
    await screen.findByText("A pet that purrs");
    await act(async () => {
      fireEvent.click(screen.getByText("← Back"));
    });
    await waitFor(() => expect(api.quitWordConnectSession).toHaveBeenCalledWith("s3"));
    await screen.findByText("Choose your subject — fill the wooden board!");
  });

  it("supports typing letters on a keyboard", async () => {
    api.startWordConnectSession.mockResolvedValue({ sessionId: "s4", level: level({}) });
    mount();
    fireEvent.click(await screen.findByText("Physics"));
    await screen.findByText("A pet that purrs");
    await act(async () => {
      fireEvent.keyDown(window, { key: "c" });
    });
    expect(document.querySelectorAll(".lt.used").length).toBe(1);
    await waitFor(() => expect(document.querySelector('[data-slot="0"]')?.textContent).toBe("C"), { timeout: 2000 });
    await act(async () => {
      fireEvent.keyDown(window, { key: "Backspace" });
    });
    expect(document.querySelectorAll(".lt.used").length).toBe(0);
    expect(play).toHaveBeenCalledWith("undo");
  });

  it("shows a maintenance message instead of subjects when the game is closed", async () => {
    api.getWordConnectConfig.mockResolvedValue({
      status: "maintenance", livesPerLevel: 3, baseReward: 500, perfectBonus: 200, levelsPerGame: 8, leaderboardEnabled: true,
    });
    mount();
    expect(await screen.findByText(/down for maintenance/)).toBeTruthy();
    expect(screen.queryByText("Physics")).toBeNull();
  });

  it("surfaces start errors from the server", async () => {
    api.startWordConnectSession.mockRejectedValue({ response: { data: { message: "No puzzles available for that subject yet." } } });
    mount();
    fireEvent.click(await screen.findByText("Physics"));
    expect(await screen.findByText("No puzzles available for that subject yet.")).toBeTruthy();
  });
});
