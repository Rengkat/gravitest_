import { apiClient } from "./client";

// Admin control of "Where is Madam Koi Koi?" (the API keeps its original internal name, "karmen").

export type ClueField = "clueCulture" | "clueFood" | "clueLandmark" | "clueLanguage" | "clueMineral";
export const CLUE_FIELDS: ClueField[] = ["clueCulture", "clueFood", "clueLandmark", "clueLanguage", "clueMineral"];

export type AchievementRule =
  | { type: "secondsLeftAtLeast"; value: number }
  | { type: "secondsLeftAtMost"; value: number }
  | { type: "streakAtLeast"; value: number }
  | { type: "gameWon" };

export interface AchievementDef {
  key: string;
  name: string;
  description: string;
  rule: AchievementRule;
}

export interface KoiAdminSettings {
  status: "active" | "maintenance";
  title: string;
  characterName: string;
  badge: string;
  subtitle: string;
  tagline: string;
  gameLength: number;
  timerSeconds: number;
  startLeads: number;
  startHints: number;
  choicesPerQuestion: number;
  points: {
    correctBase: number;
    timeBonusPerSecond: number;
    streakEvery: number;
    streakBonus: number;
    wrongPenalty: number;
    timeoutPenalty: number;
    skipPenalty: number;
  };
  interrogationEvery: number;
  interrogationHintReward: number;
  finalChase: { enabled: boolean; clues: number; seconds: number; pointsPerCorrect: number; passOnTimeout: number };
  clueLabels: Record<ClueField, string>;
  clueTemplates: { round: string; final: string };
  achievements: AchievementDef[];
  xpScoreDivisor: number;
  minXp: number;
  mapIntroMs: number;
  revealMs: number;
  leaderboardEnabled: boolean;
  soundDefaultOn: boolean;
  map: { viewBox: string; zoneNames: Record<string, string> };
}

const B = "/admin/games/karmen";

export const getKoiSettings = async (): Promise<KoiAdminSettings> => (await apiClient.get(`${B}/settings`)).data;
export const updateKoiSettings = async (patch: Partial<KoiAdminSettings>): Promise<KoiAdminSettings> => (await apiClient.patch(`${B}/settings`, patch)).data;
export const resetKoiSettings = async (): Promise<KoiAdminSettings> => (await apiClient.delete(`${B}/settings`)).data;

export interface KoiReadiness {
  ready: boolean;
  reason: string | null;
  playableCases: number;
  regions: number;
  interrogations: number;
  witnesses: number;
  artifacts: number;
}
export const getKoiReadiness = async (): Promise<KoiReadiness> => (await apiClient.get(`${B}/readiness`)).data;

export interface KoiAdminStats {
  plays: number;
  players: number;
  avgScore: number;
  winRate: number;
  content: number;
  ready: boolean;
}
export const getKoiAdminStats = async (): Promise<KoiAdminStats> => (await apiClient.get(`${B}/stats`)).data;

export interface KoiRegion {
  key: string;
  name: string;
  zone: string;
  caseId: string | null;
  caseActive: boolean;
}
export const getKoiRegions = async (): Promise<KoiRegion[]> => (await apiClient.get(`${B}/regions`)).data;

// ── Content ──
export interface KoiCase {
  id: string;
  name: string;
  capital: string;
  zone: string;
  slogan: string;
  minerals: string;
  notable: string;
  clueCulture: string;
  clueFood: string;
  clueLandmark: string;
  clueLanguage: string;
  clueMineral: string;
  extraHint: string;
  /** Alternative wordings per clue field; one of main + variants is shown per game. */
  clueVariants?: Partial<Record<ClueField, string[]>>;
  regionKey: string | null;
  wrongAnswers: string[];
  isActive: boolean;
}
export interface KoiInterrogation {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  witnessName: string;
  witnessRole: string;
  witnessSvg: string | null;
  isActive: boolean;
}
export interface KoiArtifact {
  id: string;
  name: string;
  iconSvg: string | null;
  sortOrder: number;
  isActive: boolean;
}
export interface KoiWitness {
  id: string;
  label: string;
  avatarSvg: string | null;
  sortOrder: number;
  isActive: boolean;
}

export type ContentKind = "cases" | "interrogations" | "artifacts" | "witnesses";

export async function listContent<T>(kind: ContentKind): Promise<T[]> {
  return (await apiClient.get(`${B}/${kind}`)).data;
}
export async function createContent<T>(kind: ContentKind, body: Record<string, unknown>): Promise<T> {
  return (await apiClient.post(`${B}/${kind}`, body)).data;
}
export async function updateContent<T>(kind: ContentKind, id: string, body: Record<string, unknown>): Promise<T> {
  return (await apiClient.patch(`${B}/${kind}/${id}`, body)).data;
}
export async function deleteContent(kind: ContentKind, id: string): Promise<void> {
  await apiClient.delete(`${B}/${kind}/${id}`);
}
