import { apiClient } from "./client";

// Admin control of "Who Wants to Be a Scholar?". Questions and subjects are NOT
// managed here: the game draws from the main question bank.

export interface AdminScholarSettings {
  status: "active" | "maintenance";
  questionsPerGame: number;
  /** Seconds per question; 0 = untimed. */
  timePerQuestionSec: number;
  prizeLadder: number[];
  milestoneIndexes: number[];
  lifelines: { ll50: boolean; phone: boolean; crowd: boolean; skip: boolean };
  difficultyProgression: boolean;
  walkAwayPays: "guaranteed" | "current";
  leaderboardEnabled: boolean;
  /** null = every subject that has enough playable questions. */
  enabledSubjects: string[] | null;
  xpPrizeDivisor: number;
  minXp: number;
  soundDefaultOn: boolean;
}

export async function getScholarSettings(): Promise<AdminScholarSettings> {
  const { data } = await apiClient.get("/admin/games/scholar/settings");
  return data;
}

export async function updateScholarSettings(patch: Partial<AdminScholarSettings>): Promise<AdminScholarSettings> {
  const { data } = await apiClient.patch("/admin/games/scholar/settings", patch);
  return data;
}

export async function resetScholarSettings(): Promise<AdminScholarSettings> {
  const { data } = await apiClient.delete("/admin/games/scholar/settings");
  return data;
}

export interface ScholarSubjectAvailability {
  subject: string;
  easy: number;
  medium: number;
  hard: number;
  total: number;
  /** Can host a full game under the current settings. */
  playable: boolean;
  /** Not switched off by the admin. */
  enabled: boolean;
  /** Playable questions a subject needs under the current settings. */
  needed: number;
}

export async function getScholarSubjectAvailability(): Promise<ScholarSubjectAvailability[]> {
  const { data } = await apiClient.get("/admin/games/scholar/subjects");
  return data;
}

export interface ScholarAdminOverview {
  windowDays: number;
  games: number;
  players: number;
  jackpots: number;
  avgPrize: number;
  avgCorrect: number;
}

export async function getScholarOverview(): Promise<ScholarAdminOverview> {
  const { data } = await apiClient.get("/admin/games/scholar/overview");
  return data;
}
