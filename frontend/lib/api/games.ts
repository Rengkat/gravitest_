import { apiClient } from "./client";

export interface GameOption {
  label: string;
  text: string;
  imageUrl: string | null;
}
export interface GamePassage {
  title: string | null;
  instructions: string | null;
  passageText: string | null;
  passageImageUrl: string | null;
}
export interface GameQuestion {
  id: string;
  text: string;
  imageUrl: string | null;
  options: GameOption[];
  passage: GamePassage | null;
}

// ═══════════════════════════════════════════════════════════════
// WHO WANTS TO BE A SCHOLAR?
// Rules (rounds, timer, prize ladder, lifelines) are set by the admin and
// come from the server — nothing about them is hard-coded in the client.
// ═══════════════════════════════════════════════════════════════

export type ScholarLifelineId = "ll50" | "phone" | "crowd" | "skip";

export interface ScholarConfig {
  status: "active" | "maintenance";
  questionsPerGame: number;
  /** Seconds per question; 0 = untimed. */
  timePerQuestionSec: number;
  prizeLadder: number[];
  /** 0-based question indexes that lock in a guaranteed prize. */
  milestoneIndexes: number[];
  lifelines: Record<ScholarLifelineId, boolean>;
  walkAwayPays: "guaranteed" | "current";
  leaderboardEnabled: boolean;
  soundDefaultOn: boolean;
}

export async function getScholarConfig(): Promise<ScholarConfig> {
  const { data } = await apiClient.get("/games/scholar/config");
  return data;
}

export interface ScholarSubject {
  subject: string;
  questionCount: number;
}

export async function getScholarSubjects(): Promise<ScholarSubject[]> {
  const { data } = await apiClient.get("/games/scholar/subjects");
  return data;
}

/** Hints a lifeline revealed for the question on screen (decided by the server). */
export interface ScholarHints {
  removed?: string[];
  phone?: { label: string; confidence: number };
  crowd?: Record<string, number>;
}

/** The game as the server sees it right now: one question at a time. */
export interface ScholarSessionView {
  sessionId: string;
  subject: string;
  index: number;
  total: number;
  question: GameQuestion;
  /** null = untimed */
  secondsRemaining: number | null;
  timePerQuestionSec: number;
  currentPrize: number;
  guaranteedPrize: number;
  config: {
    questionsPerGame: number;
    timePerQuestionSec: number;
    prizeLadder: number[];
    milestoneIndexes: number[];
    lifelines: Record<ScholarLifelineId, boolean>;
    walkAwayPays: "guaranteed" | "current";
  };
  lifelinesUsed: Partial<Record<ScholarLifelineId, boolean>>;
  hints: ScholarHints | null;
}

export async function startScholarSession(subject: string): Promise<ScholarSessionView> {
  const { data } = await apiClient.post("/games/scholar/start", { subject });
  return data;
}

/** The unfinished game to resume, or null. */
export async function getActiveScholarSession(): Promise<ScholarSessionView | null> {
  const { data } = await apiClient.get("/games/scholar/me/active");
  return data && data.sessionId ? data : null;
}

export type ScholarEndReason = "jackpot" | "wrong" | "timeout" | "walked_away" | "abandoned";

export interface ScholarAnswerResponse {
  isCorrect: boolean;
  timedOut: boolean;
  correctLabel: string | null;
  status: "in_progress" | "won" | "lost" | "quit";
  endReason: ScholarEndReason | null;
  prizeWon: number;
  guaranteedPrize: number;
  correctCount: number;
  xpEarned: number;
  /** Next question, or null when the game just ended. */
  next: ScholarSessionView | null;
}

/** selectedLabel = null reports that the countdown reached zero. */
export async function submitScholarAnswer(
  sessionId: string,
  questionId: string,
  selectedLabel: string | null,
): Promise<ScholarAnswerResponse> {
  const { data } = await apiClient.post("/games/scholar/answer", { sessionId, questionId, selectedLabel });
  return data;
}

export interface ScholarLifelineResponse {
  lifeline: ScholarLifelineId;
  view: ScholarSessionView;
}

export async function useScholarLifeline(
  sessionId: string,
  lifeline: ScholarLifelineId,
): Promise<ScholarLifelineResponse> {
  const { data } = await apiClient.post("/games/scholar/lifeline", { sessionId, lifeline });
  return data;
}

export async function quitScholarSession(
  sessionId: string,
): Promise<{ prizeWon: number; xpEarned: number }> {
  const { data } = await apiClient.post("/games/scholar/quit", { sessionId });
  return data;
}

export interface ScholarStats {
  highestScore: number;
  gamesPlayed: number;
  gamesWon: number;
  totalPrize: number;
  totalCorrect: number;
  averageCorrect: number;
  totalXp: number;
  hasGameInProgress: boolean;
}

export async function getMyScholarStats(): Promise<ScholarStats> {
  const { data } = await apiClient.get("/games/scholar/me/stats");
  return data;
}

/** One finished game — the rows of the dashboard overview's "games played" summary. */
export interface ScholarGameSummary {
  id: string;
  subject: string;
  status: "won" | "lost" | "quit" | "in_progress";
  endReason: ScholarEndReason | null;
  prizeWon: number;
  correctCount: number;
  questionsTotal: number;
  questionsReached: number;
  xpEarned: number;
  lifelinesUsed: ScholarLifelineId[];
  durationSec: number | null;
  playedAt: string;
  endedAt: string | null;
}

export interface ScholarHistoryResult {
  items: ScholarGameSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function getMyScholarHistory(params?: { page?: number; limit?: number }): Promise<ScholarHistoryResult> {
  const { data } = await apiClient.get("/games/scholar/me/history", { params });
  return data;
}

export interface ScholarAnswerDetail {
  index: number;
  questionText: string;
  options: { label: string; text: string }[];
  selectedLabel: string | null;
  correctLabel: string | null;
  isCorrect: boolean;
  timedOut: boolean;
  timeTakenSec: number;
  lifelines: string[];
  skipped: boolean;
  prizeAfter: number;
}

export interface ScholarGameDetail extends ScholarGameSummary {
  prizeLadder: number[];
  milestoneIndexes: number[];
  /** Empty for games played before per-question logging existed. */
  answers: ScholarAnswerDetail[];
}

export async function getMyScholarGameDetail(sessionId: string): Promise<ScholarGameDetail> {
  const { data } = await apiClient.get(`/games/scholar/me/sessions/${sessionId}`);
  return data;
}

export interface ScholarLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  bestPrize: number;
  totalXp: number;
  gamesPlayed: number;
  incentiveEligible: boolean;
  isCurrentUser: boolean;
}
export interface ScholarLeaderboardResult {
  entries: ScholarLeaderboardEntry[];
  currentUserEntry: ScholarLeaderboardEntry | null;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  periodResetsAt: string;
}

export async function getScholarMonthlyLeaderboard(params?: {
  page?: number;
  limit?: number;
}): Promise<ScholarLeaderboardResult> {
  const { data } = await apiClient.get("/games/scholar/leaderboard/monthly", { params });
  return data;
}

// ═══════════════════════════════════════════════════════════════
// WHERE IN NIGERIA IS MADAM KARMEN?
// ═══════════════════════════════════════════════════════════════

export interface KarmenCaseChoice {
  id: string;
  name: string;
  zone: string;
}
export interface KarmenRound {
  caseNumber: number;
  zone: string;
  clueText: string;
  choices: KarmenCaseChoice[];
  timerSeconds: number;
  leads: number;
  hintsLeft: number;
  streak: number;
  score: number;
}

export async function startKarmenSession(): Promise<{ sessionId: string; round: KarmenRound }> {
  const { data } = await apiClient.post("/games/karmen/start");
  return data;
}

export interface KarmenAnswerResponse {
  isCorrect: boolean;
  correctCaseName: string | null;
  correctCaseZone: string | null;
  pointsChange: number;
  bonusStreak: boolean;
  score: number;
  leads: number;
  streak: number;
  sessionStatus: "in_progress" | "won" | "lost" | "quit";
  interrogationReady: boolean;
  nextRound: KarmenRound | null;
  xpEarned?: number;
}

export async function submitKarmenAnswer(
  sessionId: string,
  chosenCaseId: string,
  secondsLeft: number,
): Promise<KarmenAnswerResponse> {
  const { data } = await apiClient.post("/games/karmen/answer", { sessionId, chosenCaseId, secondsLeft });
  return data;
}

export interface KarmenSkipResponse {
  score: number;
  sessionStatus: string;
  nextRound: KarmenRound | null;
  xpEarned?: number;
}
export async function skipKarmenClue(sessionId: string): Promise<KarmenSkipResponse> {
  const { data } = await apiClient.post("/games/karmen/skip", { sessionId });
  return data;
}

export async function useKarmenHint(sessionId: string): Promise<{ hint: string; hintsLeft: number }> {
  const { data } = await apiClient.post("/games/karmen/hint", { sessionId });
  return data;
}

export interface KarmenInterrogation {
  question: string;
  options: string[];
  witnessName: string;
  witnessRole: string;
}
export async function getKarmenInterrogation(sessionId: string): Promise<KarmenInterrogation> {
  const { data } = await apiClient.get("/games/karmen/interrogation", { params: { sessionId } });
  return data;
}
export async function answerKarmenInterrogation(
  sessionId: string,
  selectedIndex: number,
): Promise<{ isCorrect: boolean; correctIndex: number; hintsLeft: number }> {
  const { data } = await apiClient.post("/games/karmen/interrogation/answer", { sessionId, selectedIndex });
  return data;
}

export async function quitKarmenSession(sessionId: string): Promise<{ score: number; xpEarned: number }> {
  const { data } = await apiClient.post("/games/karmen/quit", { sessionId });
  return data;
}

export async function getMyKarmenStats(): Promise<{ highScore: number; gamesPlayed: number }> {
  const { data } = await apiClient.get("/games/karmen/me/stats");
  return data;
}

export interface KarmenLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  bestScore: number;
  gamesPlayed: number;
  incentiveEligible: boolean;
  isCurrentUser: boolean;
}
export interface KarmenLeaderboardResult {
  entries: KarmenLeaderboardEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  periodResetsAt: string;
}
export async function getKarmenMonthlyLeaderboard(params?: {
  page?: number;
  limit?: number;
}): Promise<KarmenLeaderboardResult> {
  const { data } = await apiClient.get("/games/karmen/leaderboard/monthly", { params });
  return data;
}

// ═══════════════════════════════════════════════════════════════
// WORD CONNECT
// ═══════════════════════════════════════════════════════════════

export interface WordConnectSubject {
  subjectKey: string;
  subjectName: string;
  icon: string;
  color: string;
  puzzleCount: number;
}

export interface WordConnectSafeWord {
  index: number;
  dir: "h" | "v";
  row: number;
  col: number;
  length: number;
  clue: string;
  solved: boolean;
  letters?: string;
}

export interface WordConnectLevel {
  levelNumber: number;
  totalLevels: number;
  subjectKey: string;
  subjectName: string;
  words: WordConnectSafeWord[];
  tiles: string[];
  activeWordIndex: number;
  lives: number;
  cash: number;
}

export async function getWordConnectSubjects(): Promise<WordConnectSubject[]> {
  const { data } = await apiClient.get("/games/word-connect/subjects");
  return data;
}

export async function startWordConnectSession(
  subjectKey: string,
): Promise<{ sessionId: string; level: WordConnectLevel }> {
  const { data } = await apiClient.post("/games/word-connect/start", { subjectKey });
  return data;
}

export interface WordConnectSubmitResponse {
  isCorrect: boolean;
  earned: number;
  revealedWord?: string;
  cash: number;
  lives: number;
  levelComplete: boolean;
  sessionFinished: boolean;
  nextLevel: WordConnectLevel | null;
  solution?: string[];
  currentLevel: WordConnectLevel | null;
  xpEarned?: number;
}

export async function submitWordConnectWord(
  sessionId: string,
  wordIndex: number,
  guess: string,
): Promise<WordConnectSubmitResponse> {
  const { data } = await apiClient.post("/games/word-connect/word", { sessionId, wordIndex, guess });
  return data;
}

export async function quitWordConnectSession(
  sessionId: string,
): Promise<{ cash: number; xpEarned: number }> {
  const { data } = await apiClient.post("/games/word-connect/quit", { sessionId });
  return data;
}

export async function getMyWordConnectStats(): Promise<{ highScore: number; gamesPlayed: number }> {
  const { data } = await apiClient.get("/games/word-connect/me/stats");
  return data;
}

export interface WordConnectLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  bestScore: number;
  wordsSolved: number;
  gamesPlayed: number;
  incentiveEligible: boolean;
  isCurrentUser: boolean;
}
export interface WordConnectLeaderboardResult {
  entries: WordConnectLeaderboardEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  periodResetsAt: string;
}
export async function getWordConnectMonthlyLeaderboard(params?: {
  page?: number;
  limit?: number;
}): Promise<WordConnectLeaderboardResult> {
  const { data } = await apiClient.get("/games/word-connect/leaderboard/monthly", { params });
  return data;
}
