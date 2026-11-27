import { isAxiosError } from "axios";
import { apiClient } from "./client";

export type ChallengeStatus = "draft" | "scheduled" | "live" | "finalizing" | "completed" | "cancelled";
export type ChallengeTheme = "emerald" | "gold" | "violet" | "rose" | "sky";
export type EntryStatus = "joined" | "in_progress" | "submitted" | "disqualified";

export interface PrizeTier {
  rank: number;
  title: string;
  description?: string;
  amountNaira?: number;
}

export interface MyEntry {
  status: EntryStatus;
  score: number | null;
  rank: number | null;
  prizeRank: number | null;
  startedAt: string | null;
  deadlineAt: string | null;
}

export interface ChallengeCard {
  id: string;
  title: string;
  cadence: string;
  examType: string | null;
  subject: string | null;
  theme: ChallengeTheme;
  status: ChallengeStatus;
  registrationOpensAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  durationMinutes: number;
  questionCount: number;
  participantCount: number;
  maxParticipants: number | null;
  minTier: string | null;
  prizes: PrizeTier[];
  prizePoolNaira: number;
  recommended: boolean;
  myEntry: MyEntry | null;
}

export type JoinBlock = "joined" | "cancelled" | "closed" | "ended" | "not_open" | "tier" | "full";

export interface ChallengeDetail extends ChallengeCard {
  description: string | null;
  prizeNote: string | null;
  rules: {
    pointsPerCorrect: number;
    penaltyPerWrong: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    leaderboardVisibility: "live" | "after_close";
    maxScore: number;
  };
  phase: "not_open" | "registration" | "live" | "ended";
  canJoin: { ok: boolean; reason?: JoinBlock; minTier?: string | null };
  serverNow: string;
}

export interface AttemptQuestion {
  id: string;
  index: number;
  questionText: string;
  imageUrl: string | null;
  passageText: string | null;
  subject: string;
  /** `key` identifies the option when saving an answer; the screen labels options A, B, C… by position. */
  options: { key: string; text: string; imageUrl: string | null }[];
}

export interface Attempt {
  challengeId: string;
  title: string;
  status: EntryStatus;
  startedAt: string;
  deadlineAt: string;
  serverNow: string;
  durationMinutes: number;
  total: number;
  answers: Record<string, string>;
  questions: AttemptQuestion[];
}

export interface ReviewQuestion {
  id: string;
  index: number;
  questionText: string;
  imageUrl: string | null;
  passageText: string | null;
  explanation: string | null;
  subject: string;
  topic: string | null;
  pickedKey: string | null;
  correctKey: string;
  isCorrect: boolean;
  options: { key: string; text: string; imageUrl: string | null }[];
}

export interface ChallengeResult {
  status: EntryStatus;
  challenge: { id: string; title: string; status: ChallengeStatus; endsAt: string | null; examType: string | null; theme: ChallengeTheme };
  score: number | null;
  maxScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
  questionCount: number;
  timeTakenSec: number | null;
  rank: number | null;
  isFinalRank: boolean;
  totalSubmitted: number;
  topPercent: number | null;
  prize: PrizeTier | null;
  prizeRank: number | null;
  prizeStatus: "none" | "pending" | "paid" | "forfeited";
  claimContact: string | null;
  disqualifyReason: string | null;
  reviewAvailable: boolean;
  review: ReviewQuestion[] | null;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  avatarUrl: string | null;
  score: number;
  timeTakenSec: number | null;
  isMe: boolean;
  prizeRank: number | null;
}

export interface LeaderboardView {
  hidden: boolean;
  final: boolean;
  total: number;
  entries: LeaderboardRow[];
  me: { rank: number; score: number; timeTakenSec: number | null } | null;
}

export interface HallOfFameEntry {
  challengeId: string;
  challengeTitle: string;
  examType: string | null;
  theme: ChallengeTheme;
  finalizedAt: string | null;
  rank: number;
  name: string;
  avatarUrl: string | null;
  score: number;
  prize: string | null;
}

export type ChallengeTab = "live" | "upcoming" | "completed" | "mine";

export async function listChallenges(tab: ChallengeTab): Promise<{ serverNow: string; items: ChallengeCard[] }> {
  const { data } = await apiClient.get("/challenges", { params: { tab } });
  return data;
}
export async function getChallenge(id: string): Promise<ChallengeDetail> {
  const { data } = await apiClient.get(`/challenges/${id}`);
  return data;
}
export async function joinChallenge(id: string): Promise<MyEntry> {
  const { data } = await apiClient.post(`/challenges/${id}/join`);
  return data;
}
export async function startChallenge(id: string): Promise<Attempt> {
  const { data } = await apiClient.post(`/challenges/${id}/start`);
  return data;
}
export async function saveChallengeAnswer(id: string, questionId: string, key: string | null): Promise<void> {
  await apiClient.put(`/challenges/${id}/answers`, { questionId, key });
}
export async function reportFocusLoss(id: string, blur: number): Promise<void> {
  await apiClient.post(`/challenges/${id}/integrity`, { blur });
}
export async function submitChallenge(id: string): Promise<ChallengeResult> {
  const { data } = await apiClient.post(`/challenges/${id}/submit`);
  return data;
}
export async function getChallengeResult(id: string): Promise<ChallengeResult> {
  const { data } = await apiClient.get(`/challenges/${id}/result`);
  return data;
}
export async function getChallengeLeaderboard(id: string, limit = 50): Promise<LeaderboardView> {
  const { data } = await apiClient.get(`/challenges/${id}/leaderboard`, { params: { limit } });
  return data;
}
export async function getHallOfFame(): Promise<HallOfFameEntry[]> {
  const { data } = await apiClient.get("/challenges/hall-of-fame");
  return data;
}
export async function setClaimContact(id: string, contact: string): Promise<{ claimContact: string }> {
  const { data } = await apiClient.patch(`/challenges/${id}/claim-contact`, { contact });
  return data;
}

/* ─── Failures ─────────────────────────────────────────────────────────── */

export interface ChallengeFailure {
  /** Stable server code: tier_required, challenge_full, not_open, ended, not_live, already_submitted, time_up … */
  code: string | null;
  message: string;
  minTier?: string | null;
  /** Worth offering "Try again" (a network blip or a server hiccup). */
  retryable: boolean;
}

const GENERIC = "Something went wrong. Please try again.";

export function challengeFailure(err: unknown): ChallengeFailure {
  if (!isAxiosError(err)) return { code: null, message: GENERIC, retryable: true };
  if (!err.response) return { code: "network", message: "Can't reach Gravitest. Check your connection.", retryable: true };
  const status = err.response.status;
  const data = (err.response.data ?? {}) as { code?: string; message?: unknown; minTier?: string | null };
  const code = typeof data.code === "string" ? data.code : null;
  const message = typeof data.message === "string" && data.message.trim() ? data.message : Array.isArray(data.message) ? String(data.message[0]) : GENERIC;
  if (status >= 500 && !code) return { code, message: GENERIC, retryable: true };
  return { code, message, minTier: data.minTier ?? null, retryable: status >= 500 || status === 429 };
}
