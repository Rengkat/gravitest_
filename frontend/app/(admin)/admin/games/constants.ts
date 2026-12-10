import type { Game, GameCategory, GameSlug, GameStatus } from "./types";

// ─── GAME METADATA ────────────────────────────────────────────
export const GAME_CONFIGS: Record<
  GameSlug,
  {
    name: string;
    color: string;
    bg: string;
    category: GameCategory;
    description: string;
    questionLabel: string; // what the admin calls the content items of this game
  }
> = {
  scholar: {
    name: "Who Wants to Be a Scholar?",
    color: "#f59e0b",
    bg: "#fef3c7",
    category: "trivia",
    description: "Answer 15 questions correctly to win ₦1,000,000!",
    questionLabel: "Questions",
  },
  "word-connect": {
    name: "Word Connect",
    color: "#8b5cf6",
    bg: "#ede9fe",
    category: "puzzle",
    description: "Solve interlocking clues across school subjects and fill the board.",
    questionLabel: "Puzzles",
  },
  "madam-karmen": {
    name: "Where is Madam Koi Koi?",
    color: "#10b981",
    bg: "#d1fae5",
    category: "adventure",
    description: "Track Madam Koi Koi across all 36 states using clues.",
    questionLabel: "Locations",
  },
  "algebra-heist": {
    name: "Biodun's Algebra Heist",
    color: "#3b82f6",
    bg: "#dbeafe",
    category: "academic",
    description: "Solve algebra equations to unlock doors and escape the monster.",
    questionLabel: "Equations",
  },
};

// ─── CATEGORY CONFIG ─────────────────────────────────────────
export const CATEGORY_CONFIG: Record<GameCategory, { label: string; color: string; bg: string }> = {
  academic: { label: "Academic", color: "#3b82f6", bg: "#dbeafe" },
  puzzle: { label: "Puzzle", color: "#8b5cf6", bg: "#ede9fe" },
  trivia: { label: "Trivia", color: "#f59e0b", bg: "#fef3c7" },
  adventure: { label: "Adventure", color: "#10b981", bg: "#d1fae5" },
};

// ─── STATUS CONFIG ────────────────────────────────────────────
export const STATUS_CONFIG: Record<GameStatus, { label: string; color: string; bg: string }> = {
  active: { label: "Active", color: "#10b981", bg: "#d1fae5" },
  beta: { label: "Beta", color: "#f97316", bg: "#ffedd5" },
  maintenance: { label: "Maintenance", color: "#ef4444", bg: "#fee2e2" },
  disabled: { label: "Disabled", color: "#6b7280", bg: "#f3f4f6" },
};

// Static identity of each game. Nothing numeric lives here: plays, scores, completion,
// content counts and status all come from the server (see useGames → /admin/games/overview).
export const GAME_CATALOG: Game[] = (Object.keys(GAME_CONFIGS) as GameSlug[]).map((slug, i) => {
  const cfg = GAME_CONFIGS[slug];
  return {
    id: `game_${i + 1}`,
    name: cfg.name,
    slug,
    description: cfg.description,
    category: cfg.category,
    status: "active",
    totalPlays: 0,
    avgScore: 0,
    avgTime: 0,
    questionsCount: 0,
    lastUpdated: "—",
    completionRate: 0,
    weeklyTrend: [0, 0, 0, 0, 0, 0, 0],
    tracked: false,
  };
});
