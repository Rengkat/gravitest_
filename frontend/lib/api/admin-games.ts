import { apiClient } from "./client";
import type { GameStatus, WordConnectDifficulty } from "./games";

// ── Cross-game overview (every number is computed server-side) ──────────
export interface AdminGameOverviewRow {
  id: string;
  name: string;
  tracked: boolean;
  status: GameStatus;
  totalPlays: number;
  uniquePlayers: number;
  avgScore: number;
  completionRate: number;
  avgSessionSeconds: number;
  contentCount: number | null;
  lastPlayedAt: string | null;
  weeklyPlays: number[];
}

export async function getAdminGamesOverview(): Promise<AdminGameOverviewRow[]> {
  const { data } = await apiClient.get("/admin/games/overview");
  return data;
}

// ── Word Connect ────────────────────────────────────────────────────────
export interface WcAdminWord {
  word: string;
  dir: "h" | "v";
  row: number;
  col: number;
  clue: string;
}

export interface WcAdminPuzzle {
  id: string;
  subjectKey: string;
  subjectName: string;
  icon: string;
  orderIndex: number;
  difficulty: WordConnectDifficulty;
  words: WcAdminWord[];
  isActive: boolean;
  seedKey: string | null;
  timesPlayed: number;
  timesCleared: number;
  createdAt: string;
}

export interface WcPuzzleList {
  items: WcAdminPuzzle[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface WcPuzzleQuery {
  subjectKey?: string;
  difficulty?: WordConnectDifficulty;
  isActive?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export async function listWcPuzzles(q: WcPuzzleQuery): Promise<WcPuzzleList> {
  const { data } = await apiClient.get("/admin/games/word-connect/puzzles", {
    params: { ...q, isActive: q.isActive === undefined ? undefined : String(q.isActive) },
  });
  return data;
}

export interface WcPuzzleInput {
  subjectKey: string;
  difficulty: WordConnectDifficulty;
  words: WcAdminWord[];
  isActive?: boolean;
}

export async function createWcPuzzle(body: WcPuzzleInput): Promise<WcAdminPuzzle> {
  const { data } = await apiClient.post("/admin/games/word-connect/puzzles", body);
  return data;
}

export async function updateWcPuzzle(
  id: string,
  body: Partial<WcPuzzleInput>,
): Promise<WcAdminPuzzle> {
  const { data } = await apiClient.patch(`/admin/games/word-connect/puzzles/${id}`, body);
  return data;
}

export async function deleteWcPuzzle(id: string): Promise<{ deleted: boolean; deactivated: boolean }> {
  const { data } = await apiClient.delete(`/admin/games/word-connect/puzzles/${id}`);
  return data;
}

export interface WcAutoLayoutResult {
  words: WcAdminWord[];
  unplaced: string[];
  rows: number;
  cols: number;
  errors: string[];
  warnings: string[];
}

export async function autoLayoutWc(
  words: Array<{ word: string; clue: string }>,
): Promise<WcAutoLayoutResult> {
  const { data } = await apiClient.post("/admin/games/word-connect/puzzles/auto-layout", { words });
  return data;
}

export interface WcSubjectCoverage {
  subjectKey: string;
  subjectName: string;
  icon: string;
  total: number;
  active: number;
  easy: number;
  medium: number;
  hard: number;
  timesPlayed: number;
  clearRate: number;
}

export interface WcCoverage {
  subjects: WcSubjectCoverage[];
  allSubjects: Array<{ key: string; name: string }>;
}

export async function getWcCoverage(): Promise<WcCoverage> {
  const { data } = await apiClient.get("/admin/games/word-connect/subjects");
  return data;
}

export interface WcAnalytics {
  days: number;
  kpis: {
    totalPlays: number;
    uniquePlayers: number;
    avgScore: number;
    completionRate: number;
    avgSessionSeconds: number;
    wordsSolved: number;
    wordsMissed: number;
    accuracy: number;
    levelsCleared: number;
    totalCashAwarded: number;
    totalXpAwarded: number;
  };
  daily: Array<{ date: string; plays: number; players: number }>;
  bySubject: Array<{
    subjectKey: string;
    subjectName: string;
    plays: number;
    avgScore: number;
    wordsSolved: number;
    completionRate: number;
  }>;
  byDifficulty: Array<{
    difficulty: WordConnectDifficulty;
    puzzles: number;
    timesPlayed: number;
    clearRate: number;
  }>;
  hardestPuzzles: Array<{
    id: string;
    subjectKey: string;
    subjectName: string;
    difficulty: WordConnectDifficulty;
    timesPlayed: number;
    clearRate: number;
    words: string[];
  }>;
}

export async function getWcAnalytics(days: number): Promise<WcAnalytics> {
  const { data } = await apiClient.get("/admin/games/word-connect/analytics", { params: { days } });
  return data;
}

export interface WcSettings {
  status: GameStatus;
  livesPerLevel: number;
  baseReward: number;
  perfectBonus: number;
  levelsPerGame: number;
  tileCount: number;
  minDecoys: number;
  leaderboardEnabled: boolean;
}

export async function getWcSettings(): Promise<WcSettings> {
  const { data } = await apiClient.get("/admin/games/word-connect/settings");
  return data;
}

export async function updateWcSettings(body: Partial<WcSettings>): Promise<WcSettings> {
  const { data } = await apiClient.put("/admin/games/word-connect/settings", body);
  return data;
}
