import { apiClient } from "./client";

// One card per game, built from the database (this used to be hard-coded sample data).
export interface AdminGameCard {
  /** "scholar" | "karmen" | "word-connect" — picks which admin panels open. */
  slug: string;
  name: string;
  category: string;
  description: string;
  status: "active" | "maintenance";
  /** What `stats.content` counts: Questions, Locations, Puzzles... */
  contentLabel: string;
  stats: { plays: number; players: number; avgScore: number; winRate: number; content: number };
  /** Finished games per day for the last 7 days, oldest first. */
  activity: number[];
  ready: boolean;
  panels: { settings: boolean; content: boolean; analytics: boolean };
}

export async function getAdminGamesOverview(): Promise<AdminGameCard[]> {
  const { data } = await apiClient.get("/admin/games/overview");
  return data;
}
