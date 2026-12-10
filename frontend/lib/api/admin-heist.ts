import { apiClient } from "./client";
import type { GameStatus } from "./games";

// Admin control of "Biodun's Algebra Heist" (server id and route: algebra-heist).

export type HeistClass = "JSS1" | "JSS2" | "JSS3" | "SSS1" | "SSS2" | "SSS3";
export const HEIST_CLASSES: Array<{ key: HeistClass; description: string }> = [
  { key: "JSS1", description: "Simple Equations" },
  { key: "JSS2", description: "2-step Equations" },
  { key: "JSS3", description: "Brackets" },
  { key: "SSS1", description: "Linear + Brackets" },
  { key: "SSS2", description: "Fractions" },
  { key: "SSS3", description: "Quadratics" },
];

export interface HeistSettings {
  status: GameStatus;
  title: string;
  tagline: string;
  roomCount: number;
  doorsPerRoom: number;
  rooms: { name: string; emoji: string }[];
  roomTimes: number[];
  extraSecondsPerStep: number;
  maxWrongTiles: number;
  maxTimeouts: number;
  wrongTilePenaltySec: number;
  maxHints: number;
  hintPenaltySec: number;
  extraDecoys: number;
  scoring: { doorBase: number; timeBonusDivisor: number; streakBonus: number; roomClearBonus: number };
  xpScoreDivisor: number;
  minXp: number;
  leaderboardEnabled: boolean;
  soundDefaultOn: boolean;
}

const B = "/admin/games/algebra-heist";

export const getHeistSettings = async (): Promise<HeistSettings> => (await apiClient.get(`${B}/settings`)).data;
export const updateHeistSettings = async (patch: Partial<HeistSettings>): Promise<HeistSettings> =>
  (await apiClient.patch(`${B}/settings`, patch)).data;
export const resetHeistSettings = async (): Promise<HeistSettings> => (await apiClient.delete(`${B}/settings`)).data;

export interface HeistReadiness {
  ready: boolean;
  reason: string | null;
  totalActive: number;
  classes: { key: HeistClass; label: string; active: number; perRoom: number[]; playable: boolean }[];
}
export const getHeistReadiness = async (): Promise<HeistReadiness> => (await apiClient.get(`${B}/readiness`)).data;

export interface HeistAnalytics {
  days: number;
  kpis: {
    totalPlays: number;
    uniquePlayers: number;
    avgScore: number;
    completionRate: number;
    avgSessionSeconds: number;
    doorsSolved: number;
    roomsCleared: number;
    timeouts: number;
    wrongTiles: number;
    hintsUsed: number;
    totalXpAwarded: number;
  };
  daily: { date: string; plays: number; players: number }[];
  byClass: { classLevel: HeistClass; plays: number; avgScore: number; winRate: number; avgRoomsCleared: number }[];
  byRoom: { room: number; reached: number; cleared: number; clearRate: number }[];
  hardest: {
    id: string;
    classLevel: HeistClass;
    room: number;
    equation: string;
    served: number;
    solved: number;
    solveRate: number;
  }[];
}
export const getHeistAnalytics = async (days: number): Promise<HeistAnalytics> =>
  (await apiClient.get(`${B}/analytics`, { params: { days } })).data;

// ── Equations ──
export interface HeistEquation {
  id: string;
  classLevel: HeistClass;
  room: number;
  equation: string;
  steps: string[];
  distractors: string[];
  isActive: boolean;
  seedKey: string | null;
  timesServed: number;
  timesSolved: number;
  createdAt: string;
  updatedAt: string;
}

export interface HeistEquationInput {
  classLevel: HeistClass;
  room: number;
  equation: string;
  steps: string[];
  distractors: string[];
  isActive?: boolean;
}

export interface HeistEquationQuery {
  classLevel?: HeistClass;
  room?: number;
  isActive?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface HeistEquationList {
  items: HeistEquation[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function listHeistEquations(q: HeistEquationQuery): Promise<HeistEquationList> {
  const { data } = await apiClient.get(`${B}/equations`, {
    params: { ...q, isActive: q.isActive === undefined ? undefined : String(q.isActive) },
  });
  return data;
}
export const createHeistEquation = async (body: HeistEquationInput): Promise<HeistEquation> =>
  (await apiClient.post(`${B}/equations`, body)).data;
export const updateHeistEquation = async (id: string, body: Partial<HeistEquationInput>): Promise<HeistEquation> =>
  (await apiClient.patch(`${B}/equations/${id}`, body)).data;
export const deleteHeistEquation = async (id: string): Promise<{ deleted: boolean; deactivated: boolean }> =>
  (await apiClient.delete(`${B}/equations/${id}`)).data;

export interface HeistBulkResult {
  created: number;
  skipped: number;
  errors: { row: number; message: string }[];
}
export const bulkCreateHeistEquations = async (
  rows: Omit<HeistEquationInput, "isActive">[],
): Promise<HeistBulkResult> => (await apiClient.post(`${B}/equations/bulk`, { rows })).data;

export const checkHeistEquation = async (
  equation: string,
  steps: string[],
): Promise<{ ok: boolean; warnings: string[] }> => (await apiClient.post(`${B}/equations/check`, { equation, steps })).data;
