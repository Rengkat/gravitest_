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
// WHERE IS MADAM KOI KOI?  (the API keeps its original internal name, "karmen")
// Every rule, string, the map, artifacts and witnesses come from the server,
// where the admin controls them. The server also owns the clock and scoring.
// ═══════════════════════════════════════════════════════════════

export type KoiClueField = "clueCulture" | "clueFood" | "clueLandmark" | "clueLanguage" | "clueMineral";

export interface KoiConfig {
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
  clueLabels: Record<KoiClueField, string>;
  achievements: { key: string; name: string; description: string }[];
  mapIntroMs: number;
  revealMs: number;
  leaderboardEnabled: boolean;
  soundDefaultOn: boolean;
  map: { viewBox: string; zoneNames: Record<string, string> };
  artifacts: { name: string; iconSvg: string | null }[];
  /** The signed-in user, from the database: nobody is asked for a name. */
  player: { displayName: string; firstName: string };
  ready: boolean;
  notReadyReason: string | null;
}

export async function getKoiConfig(): Promise<KoiConfig> {
  const { data } = await apiClient.get("/games/karmen/config");
  return data;
}

export interface KoiMapRegion {
  key: string;
  name: string;
  zone: string;
  /** SVG path data */
  d: string;
  cx: number;
  cy: number;
}
export interface KoiMap {
  viewBox: string;
  zoneNames: Record<string, string>;
  regions: KoiMapRegion[];
}

export async function getKoiMap(): Promise<KoiMap> {
  const { data } = await apiClient.get("/games/karmen/map");
  return data;
}

export interface KoiState {
  score: number;
  leads: number;
  streak: number;
  hintsLeft: number;
  achievements: string[];
  /** Round indexes whose artifact has been recovered. */
  unlockedArtifacts: number[];
  /** Region keys of the states already played this game (shaded on the map). */
  visited: string[];
}

interface KoiViewBase {
  sessionId: string;
  index: number;
  total: number;
  zone: string;
  zoneName: string;
  clueField: KoiClueField;
  clueLabel: string;
  /** Sanitised HTML (only <strong>, <em>, <br>). */
  clueText: string;
  choices: { key: string; name: string }[];
  hinted: boolean;
  state: KoiState;
}
export interface KoiRoundView extends KoiViewBase {
  kind: "round";
  witness: { label: string; avatarSvg: string | null } | null;
  timerSeconds: number;
  secondsLeft: number;
  clockStarted: boolean;
  interrogationReady: boolean;
  interrogationOpen: boolean;
}
export interface KoiFinalView extends KoiViewBase {
  kind: "final";
  clueIndex: number;
  clues: number;
  seconds: number;
  secondsLeft: number;
}
export type KoiView = KoiRoundView | KoiFinalView;

export async function startKoiSession(): Promise<KoiView> {
  const { data } = await apiClient.post("/games/karmen/start");
  return data;
}

export async function getActiveKoiSession(): Promise<KoiView | null> {
  const { data } = await apiClient.get("/games/karmen/me/active");
  return data && data.sessionId ? data : null;
}

/** The map intro closed: starts the server's clue clock. */
export async function beginKoiRound(sessionId: string): Promise<{ secondsLeft: number }> {
  const { data } = await apiClient.post("/games/karmen/begin", { sessionId });
  return data;
}

export type KoiEndReason = "arrested" | "out_of_leads" | "chase_failed" | "walked_away" | "abandoned";

export interface KoiEndSummary {
  won: boolean;
  reason: KoiEndReason | null;
  score: number;
  statesCracked: number;
  statesTotal: number;
  leads: number;
  startLeads: number;
  xpEarned: number;
  durationSec: number;
  achievements: { key: string; name: string; description: string }[];
}

export interface KoiAnswerResponse {
  kind: "round" | "final";
  isCorrect: boolean;
  timedOut: boolean;
  chosenKey: string | null;
  correct: { key: string; name: string; capital: string; slogan: string; minerals: string; notable: string; zone: string } | null;
  points: number;
  streakBonus: boolean;
  secondsLeft: number;
  newAchievements: { key: string; name: string; description: string }[];
  artifactIndex: number | null;
  state: KoiState;
  status: "in_progress" | "won" | "lost" | "quit";
  endReason: KoiEndReason | null;
  end: KoiEndSummary | null;
  next: KoiView | null;
}

/** chosenKey = null reports that the countdown reached zero. */
export async function submitKoiAnswer(sessionId: string, chosenKey: string | null): Promise<KoiAnswerResponse> {
  const { data } = await apiClient.post("/games/karmen/answer", { sessionId, chosenKey });
  return data;
}

export interface KoiSkipResponse {
  status: KoiAnswerResponse["status"];
  endReason: KoiEndReason | null;
  state: KoiState;
  end: KoiEndSummary | null;
  next: KoiView | null;
}
export async function skipKoiClue(sessionId: string): Promise<KoiSkipResponse> {
  const { data } = await apiClient.post("/games/karmen/skip", { sessionId });
  return data;
}

export async function useKoiHint(sessionId: string): Promise<{ hint: string; hintsLeft: number }> {
  const { data } = await apiClient.post("/games/karmen/hint", { sessionId });
  return data;
}

export interface KoiInterrogation {
  question: string;
  options: string[];
  witnessName: string;
  witnessRole: string;
  witnessSvg: string | null;
}
export async function getKoiInterrogation(sessionId: string): Promise<KoiInterrogation> {
  const { data } = await apiClient.get("/games/karmen/interrogation", { params: { sessionId } });
  return data;
}

export async function answerKoiInterrogation(
  sessionId: string,
  selectedIndex: number,
): Promise<{ isCorrect: boolean; correctIndex: number; hintsLeft: number; reward: number; secondsLeft: number }> {
  const { data } = await apiClient.post("/games/karmen/interrogation/answer", { sessionId, selectedIndex });
  return data;
}

export async function quitKoiSession(sessionId: string): Promise<{ score: number; xpEarned: number; end: KoiEndSummary }> {
  const { data } = await apiClient.post("/games/karmen/quit", { sessionId });
  return data;
}

export interface KoiStats {
  highScore: number;
  gamesPlayed: number;
  gamesWon: number;
  totalXp: number;
  hasGameInProgress: boolean;
}
export async function getMyKoiStats(): Promise<KoiStats> {
  const { data } = await apiClient.get("/games/karmen/me/stats");
  return data;
}

/** One finished game: the rows of the dashboard overview's "games played" summary. */
export interface KoiGameSummary {
  id: string;
  status: "won" | "lost" | "quit";
  endReason: KoiEndReason | null;
  score: number;
  statesCracked: number;
  statesTotal: number;
  leadsLeft: number;
  achievements: string[];
  xpEarned: number;
  durationSec: number;
  playedAt: string;
}
export interface KoiHistoryResult {
  items: KoiGameSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
export async function getMyKoiHistory(params?: { page?: number; limit?: number }): Promise<KoiHistoryResult> {
  const { data } = await apiClient.get("/games/karmen/me/history", { params });
  return data;
}

export interface KoiGameDetail extends KoiGameSummary {
  answers: {
    index: number;
    phase: "round" | "final";
    stateName: string;
    capital: string | null;
    chosenName: string | null;
    clueLabel: string;
    isCorrect: boolean;
    timedOut: boolean;
    skipped: boolean;
    secondsLeft: number;
    points: number;
  }[];
}
export async function getMyKoiGameDetail(sessionId: string): Promise<KoiGameDetail> {
  const { data } = await apiClient.get(`/games/karmen/me/sessions/${sessionId}`);
  return data;
}

export interface KoiLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  bestScore: number;
  gamesPlayed: number;
  incentiveEligible: boolean;
  isCurrentUser: boolean;
}
export interface KoiLeaderboardResult {
  entries: KoiLeaderboardEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  periodResetsAt: string;
}
export async function getKoiMonthlyLeaderboard(params?: {
  page?: number;
  limit?: number;
}): Promise<KoiLeaderboardResult> {
  const { data } = await apiClient.get("/games/karmen/leaderboard/monthly", { params });
  return data;
}

// ═══════════════════════════════════════════════
// WORD CONNECT
// ═══════════════════════════════════════════════

export type WordConnectDifficulty = "easy" | "medium" | "hard";
export type GameStatus = "active" | "beta" | "maintenance" | "disabled";

/** Live rules from the server — the UI never hard-codes hearts or rewards. */
export interface WordConnectConfig {
  status: GameStatus;
  livesPerLevel: number;
  baseReward: number;
  perfectBonus: number;
  levelsPerGame: number;
  leaderboardEnabled: boolean;
}

export async function getWordConnectConfig(): Promise<WordConnectConfig> {
  const { data } = await apiClient.get("/games/word-connect/config");
  return data;
}

export interface WordConnectSubject {
  subjectKey: string;
  subjectName: string;
  icon: string;
  color: string;
  puzzleCount: number;
  levelsPerGame: number;
  puzzlesDiscovered: number;
  bestScore: number;
}

export async function getWordConnectSubjects(): Promise<WordConnectSubject[]> {
  const { data } = await apiClient.get("/games/word-connect/subjects");
  return data;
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
  difficulty: WordConnectDifficulty;
  words: WordConnectSafeWord[];
  tiles: string[];
  activeWordIndex: number;
  lives: number;
  maxLives: number;
  cash: number;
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
  cash: number;
  lives: number;
  levelComplete: boolean;
  levelCleared: boolean;
  sessionFinished: boolean;
  revealed?: { index: number; letters: string };
  /** The level to continue with (same level updated, or the next one). Null when the game is over. */
  level: WordConnectLevel | null;
  xpEarned?: number;
  totals?: { totalWordsSolved: number; levelsCleared: number };
}

export async function submitWordConnectWord(
  sessionId: string,
  wordIndex: number,
  guess: string,
): Promise<WordConnectSubmitResponse> {
  const { data } = await apiClient.post("/games/word-connect/word", {
    sessionId,
    wordIndex,
    guess,
  });
  return data;
}

export async function quitWordConnectSession(
  sessionId: string,
): Promise<{ cash: number; xpEarned: number }> {
  const { data } = await apiClient.post("/games/word-connect/quit", { sessionId });
  return data;
}

export interface WordConnectStats {
  highScore: number;
  gamesPlayed: number;
  wordsSolved: number;
  levelsCleared: number;
  totalEarned: number;
  totalXp: number;
  lastPlayedAt: string | null;
  bestSubject: {
    subjectKey: string;
    subjectName: string;
    icon: string;
    bestScore: number;
  } | null;
}

export async function getMyWordConnectStats(): Promise<WordConnectStats> {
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
  currentUserEntry: WordConnectLeaderboardEntry | null;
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

// ═══════════════════════════════════════════════
// CROSS-GAME OVERVIEW (dashboard + hub)
// ═══════════════════════════════════════════════

export interface StudentGameOverview {
  id: string;
  name: string;
  gamesPlayed: number;
  bestScore: number;
  totalXp: number;
  lastPlayedAt: string | null;
}

export async function getMyGamesOverview(): Promise<StudentGameOverview[]> {
  const { data } = await apiClient.get("/games/overview/me");
  return data;
}

export interface GameCrowdSummary {
  id: string;
  players: number;
  plays: number;
  completionRate: number;
}

export async function getGamesSummary(): Promise<GameCrowdSummary[]> {
  const { data } = await apiClient.get("/games/overview/summary");
  return data;
}

// ═══════════════════════════════════════════════
// BIODUN'S ALGEBRA HEIST
// ═══════════════════════════════════════════════

export type HeistClass = "JSS1" | "JSS2" | "JSS3" | "SSS1" | "SSS2" | "SSS3";

export interface HeistClassInfo {
  key: HeistClass;
  label: string;
  description: string;
  difficulty: "Easy" | "Medium" | "Hard" | "Expert";
  equations: number;
  playable: boolean;
}

export interface HeistScoring {
  doorBase: number;
  timeBonusDivisor: number;
  streakBonus: number;
  roomClearBonus: number;
}

export interface HeistConfig {
  status: GameStatus;
  title: string;
  tagline: string;
  roomCount: number;
  doorsPerRoom: number;
  rooms: { name: string; emoji: string }[];
  classes: HeistClassInfo[];
  rules: {
    roomTimes: number[];
    extraSecondsPerStep: number;
    maxWrongTiles: number;
    maxTimeouts: number;
    wrongTilePenaltySec: number;
    maxHints: number;
    hintPenaltySec: number;
  };
  scoring: HeistScoring;
  leaderboardEnabled: boolean;
  soundDefaultOn: boolean;
  player: { displayName: string; firstName: string };
  ready: boolean;
  notReadyReason: string | null;
}

export async function getHeistConfig(): Promise<HeistConfig> {
  const { data } = await apiClient.get("/games/algebra-heist/config");
  return data;
}

export interface HeistDoor {
  index: number;
  state: "solved" | "active" | "open";
}

export interface HeistView {
  sessionId: string;
  classLevel: HeistClass;
  room: number;
  totalRooms: number;
  roomName: string;
  roomEmoji: string;
  doors: HeistDoor[];
  currentDoor: number;
  equation: string;
  stepCount: number;
  slots: (string | null)[];
  tiles: string[];
  wrongTries: number;
  maxWrongTiles: number;
  timeLimitSec: number;
  secondsLeft: number;
  canSwitchDoor: boolean;
  hintsLeft: number;
  streak: number;
  score: number;
  timeouts: number;
  maxTimeouts: number;
  danger: number;
}

export type HeistEndReason = "escaped" | "caught_wrong_tiles" | "caught_timeouts" | "walked_away" | "abandoned";

export interface HeistEndSummary {
  status: "won" | "lost" | "quit";
  endReason: HeistEndReason;
  classLevel: HeistClass;
  score: number;
  xpEarned: number;
  roomsCleared: number;
  doorsSolved: number;
  bestStreak: number;
  hintsUsed: number;
  durationSec: number;
  newBest: boolean;
}

export type HeistEvent = "correct" | "wrong" | "door_solved" | "room_cleared" | "escaped" | "caught";

export interface HeistPlaceResponse {
  event: HeistEvent;
  slot: number;
  tile: string;
  view: HeistView | null;
  scoreDelta?: number;
  streak?: number;
  solvedDoor?: number;
  nextDoor?: number;
  roomCleared?: { room: number; bonus: number; nextRoomName: string | null; nextRoomEmoji: string | null };
  caughtReason?: "wrong_tiles" | "timeouts";
  end?: HeistEndSummary;
}

export interface HeistTimeoutResponse {
  event: "timeout" | "caught" | "not_expired";
  view: HeistView | null;
  caughtReason?: "timeouts";
  end?: HeistEndSummary;
}

export interface HeistHintResponse {
  hint: string;
  hintsLeft: number;
  view: HeistView;
}

export async function startHeistSession(classLevel: HeistClass): Promise<HeistView> {
  const { data } = await apiClient.post("/games/algebra-heist/start", { classLevel });
  return data;
}

/** The unfinished game to resume after a refresh, or null. */
export async function getActiveHeistSession(): Promise<HeistView | null> {
  const { data } = await apiClient.get("/games/algebra-heist/me/active");
  return data && data.sessionId ? (data as HeistView) : null;
}

export async function selectHeistDoor(sessionId: string, door: number): Promise<{ view: HeistView }> {
  const { data } = await apiClient.post("/games/algebra-heist/select-door", { sessionId, door });
  return data;
}

export async function placeHeistTile(sessionId: string, slot: number, tile: string): Promise<HeistPlaceResponse> {
  const { data } = await apiClient.post("/games/algebra-heist/place", { sessionId, slot, tile });
  return data;
}

export async function timeoutHeist(sessionId: string): Promise<HeistTimeoutResponse> {
  const { data } = await apiClient.post("/games/algebra-heist/timeout", { sessionId });
  return data;
}

export async function heistHint(sessionId: string): Promise<HeistHintResponse> {
  const { data } = await apiClient.post("/games/algebra-heist/hint", { sessionId });
  return data;
}

export async function quitHeist(sessionId: string): Promise<{ end: HeistEndSummary }> {
  const { data } = await apiClient.post("/games/algebra-heist/quit", { sessionId });
  return data;
}

export interface HeistStats {
  gamesPlayed: number;
  gamesWon: number;
  bestScore: number;
  doorsSolved: number;
  bestStreak: number;
  totalXp: number;
  bestClass: HeistClass | null;
}

export async function getMyHeistStats(): Promise<HeistStats> {
  const { data } = await apiClient.get("/games/algebra-heist/me/stats");
  return data;
}

export interface HeistGameSummary {
  id: string;
  classLevel: HeistClass;
  status: "won" | "lost" | "quit";
  endReason: HeistEndReason;
  score: number;
  roomsCleared: number;
  doorsSolved: number;
  bestStreak: number;
  xpEarned: number;
  durationSec: number;
  playedAt: string;
}

export interface HeistHistoryResult {
  items: HeistGameSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function getMyHeistHistory(params?: { page?: number; limit?: number }): Promise<HeistHistoryResult> {
  const { data } = await apiClient.get("/games/algebra-heist/me/history", { params });
  return data;
}

export interface HeistLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  bestScore: number;
  gamesPlayed: number;
  incentiveEligible: boolean;
  isCurrentUser: boolean;
}

export interface HeistLeaderboardResult {
  entries: HeistLeaderboardEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  periodResetsAt: string;
}

export async function getHeistMonthlyLeaderboard(params?: {
  page?: number;
  limit?: number;
}): Promise<HeistLeaderboardResult> {
  const { data } = await apiClient.get("/games/algebra-heist/leaderboard/monthly", { params });
  return data;
}
