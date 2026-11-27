import { apiClient } from "./client";
import type { ChallengeStatus, ChallengeTheme, PrizeTier } from "./challenges";

export type Cadence = "one_off" | "weekly" | "monthly" | "yearly" | "custom";
export type Recurrence = "none" | "weekly" | "monthly" | "yearly";

export interface AutoPickFilters {
  examType?: string;
  subjects?: string[];
  difficulties?: string[];
  years?: number[];
  topics?: string[];
  count: number;
}

export interface AdminChallenge {
  id: string;
  title: string;
  description: string | null;
  cadence: Cadence;
  examType: string | null;
  subject: string | null;
  status: ChallengeStatus;
  theme: ChallengeTheme;
  registrationOpensAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  durationMinutes: number;
  minTier: string | null;
  maxParticipants: number | null;
  audience: "targeted" | "all";
  pointsPerCorrect: number;
  penaltyPerWrong: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  leaderboardVisibility: "live" | "after_close";
  prizes: PrizeTier[];
  prizeNote: string | null;
  recurrence: Recurrence;
  autoPick: AutoPickFilters | null;
  questionCount: number;
  participantCount: number;
  submittedCount: number;
  publishedAt: string | null;
  finalizedAt: string | null;
  cancelReason: string | null;
  nextOccurrenceId: string | null;
  previousOccurrenceId: string | null;
  createdAt: string;
}

export interface AdminChallengeQuestion {
  id: string;
  questionId: string;
  position: number;
  questionText: string;
  subject: string;
  topic: string | null;
  difficulty: string;
  year: number | null;
  correctLabel: string;
  optionCount: number;
  hasImage: boolean;
}

export interface AdminChallengeDetail extends AdminChallenge {
  maxScore: number;
  questions: AdminChallengeQuestion[];
}

export type ChallengeInput = Partial<
  Pick<
    AdminChallenge,
    | "title" | "description" | "cadence" | "examType" | "subject" | "theme" | "durationMinutes" | "minTier" | "maxParticipants" | "audience"
    | "pointsPerCorrect" | "penaltyPerWrong" | "shuffleQuestions" | "shuffleOptions" | "leaderboardVisibility" | "prizeNote" | "recurrence"
  >
> & {
  registrationOpensAt?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  prizes?: PrizeTier[];
  autoPick?: AutoPickFilters | null;
};

export interface BankItem {
  id: string;
  questionText: string;
  examType: string;
  subject: string;
  year: number;
  difficulty: string;
  topic: string | null;
  hasImage: boolean;
  inChallenge: boolean;
}

export interface Participant {
  entryId: string;
  userId: string;
  name: string;
  shortName: string;
  email: string | null;
  phone: string | null;
  status: string;
  score: number;
  correct: number;
  wrong: number;
  unanswered: number;
  timeTakenSec: number | null;
  rank: number | null;
  focusLost: number;
  prizeRank: number | null;
  prizeStatus: "none" | "pending" | "paid" | "forfeited";
  prizeNote: string | null;
  claimContact: string | null;
  disqualifyReason: string | null;
  submittedAt: string | null;
}

export interface Analytics {
  participants: number;
  submitted: number;
  completionRate: number;
  averageScore: number;
  averageTimeSec: number;
  maxScore: number;
  scoreDistribution: { from: number; to: number; count: number }[];
  questions: { id: string; position: number; questionText: string; correctLabel: string; answeredPct: number; correctPct: number; optionPicks: Record<string, number> }[];
}

const base = "/admin/challenges";

export async function listAdminChallenges(params: { status?: string; q?: string; page?: number; limit?: number }) {
  const { data } = await apiClient.get(base, { params });
  return data as { items: AdminChallenge[]; total: number; page: number; limit: number };
}
export async function getAdminChallenge(id: string): Promise<AdminChallengeDetail> {
  const { data } = await apiClient.get(`${base}/${id}`);
  return data;
}
export async function createChallenge(input: ChallengeInput): Promise<AdminChallenge> {
  const { data } = await apiClient.post(base, input);
  return data;
}
export async function updateChallenge(id: string, input: ChallengeInput): Promise<AdminChallenge> {
  const { data } = await apiClient.patch(`${base}/${id}`, input);
  return data;
}
export async function deleteChallenge(id: string): Promise<void> {
  await apiClient.delete(`${base}/${id}`);
}
export async function cloneChallenge(id: string): Promise<AdminChallenge> {
  const { data } = await apiClient.post(`${base}/${id}/clone`);
  return data;
}
export async function publishChallenge(id: string): Promise<AdminChallenge> {
  const { data } = await apiClient.post(`${base}/${id}/publish`);
  return data;
}
export async function cancelChallenge(id: string, reason?: string): Promise<AdminChallenge> {
  const { data } = await apiClient.post(`${base}/${id}/cancel`, { reason });
  return data;
}
export async function finalizeChallenge(id: string): Promise<AdminChallenge> {
  const { data } = await apiClient.post(`${base}/${id}/finalize`);
  return data;
}
export async function searchQuestionBank(params: { q?: string; examType?: string; subject?: string; difficulty?: string; topic?: string; year?: number; challengeId?: string; page?: number; limit?: number }) {
  const { data } = await apiClient.get(`${base}/question-bank`, { params });
  return data as { total: number; page: number; limit: number; items: BankItem[] };
}
export async function addChallengeQuestions(id: string, questionIds: string[]) {
  const { data } = await apiClient.post(`${base}/${id}/questions`, { questionIds });
  return data as { added: number; skipped: number };
}
export async function removeChallengeQuestion(id: string, challengeQuestionId: string) {
  const { data } = await apiClient.delete(`${base}/${id}/questions/${challengeQuestionId}`);
  return data as { removed: boolean; questionCount: number };
}
export async function reorderChallengeQuestions(id: string, challengeQuestionIds: string[]) {
  await apiClient.put(`${base}/${id}/questions/order`, { challengeQuestionIds });
}
export async function autoPickQuestions(id: string, filters: AutoPickFilters, apply: boolean) {
  const { data } = await apiClient.post(`${base}/${id}/auto-pick`, { ...filters, apply });
  return data as { requested: number; found: number; applied: boolean; questions: { id: string; questionText: string; subject: string; year: number | null; difficulty: string }[] };
}
export async function listParticipants(id: string, params: { page?: number; limit?: number; search?: string }) {
  const { data } = await apiClient.get(`${base}/${id}/participants`, { params });
  return data as { total: number; page: number; limit: number; items: Participant[] };
}
export async function disqualifyEntry(id: string, entryId: string, reason: string) {
  const { data } = await apiClient.post(`${base}/${id}/entries/${entryId}/disqualify`, { reason });
  return data as { disqualified: boolean; reranked: boolean };
}
export async function setPrizeStatus(id: string, entryId: string, status: "pending" | "paid" | "forfeited", note?: string) {
  const { data } = await apiClient.patch(`${base}/${id}/entries/${entryId}/prize`, { status, note });
  return data;
}
export async function getAnalytics(id: string): Promise<Analytics> {
  const { data } = await apiClient.get(`${base}/${id}/analytics`);
  return data;
}
