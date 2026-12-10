// ─── GAME IDENTITY ───────────────────────────────────────────
// The four games on the student dashboard. Every one is backed by the real API
// (settings, content bank, stats); there are no placeholder games here any more.
export type GameSlug =
  | "scholar" // Who Wants to Be a Scholar (Millionaire)
  | "word-connect" // Word Connect
  | "madam-karmen" // Where is Madam Koi Koi? (server id kept for compatibility)
  | "algebra-heist"; // Biodun's Algebra Heist

export type GameCategory = "academic" | "puzzle" | "trivia" | "adventure";
export type GameStatus = "active" | "maintenance" | "beta" | "disabled";
export type ViewMode = "overview" | "questions" | "settings" | "analytics";

export interface Game {
  id: string;
  name: string;
  slug: GameSlug;
  description: string;
  category: GameCategory;
  status: GameStatus;
  totalPlays: number;
  avgScore: number;
  avgTime: number; // seconds
  questionsCount: number;
  lastUpdated: string;
  completionRate: number; // 0–100
  weeklyTrend: number[]; // 7 values, plays per day
  /** true once the server has reported numbers for this game. */
  tracked: boolean;
}

export interface GameFilters {
  category: GameCategory | "";
  status: GameStatus | "";
  search: string;
}
