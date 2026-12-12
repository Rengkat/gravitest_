import { StudentProfile } from '../entities/student-profile.entity';
import { ExamSession } from '../entities/exam-session.entity';
import { WeakTopicStatus } from 'src/common/enums/enums';
import type { PerformanceResult } from '../utils/performance.util';

// ─── Overview / Dashboard ──────────────────────────────────────────────────────

export interface StudentOverview {
  profile: StudentProfile;
  stats: {
    totalXp: number;
    level: number;
    levelTitle: string;
    currentStreak: number;
    longestStreak: number;
    averageScore: number;
    totalExamsTaken: number;
    totalQuestionsAttempted: number;
    totalQuestionsCorrect: number;
    accuracyRate: number;
    totalMinutesStudied: number;
    bestScore: number | null;
    worstScore: number | null;
    leaderboardRank: number | null;
    percentileStanding: number | null;
  };
  recentSessions: ExamSession[];
  weakTopics: DerivedWeakTopic[];
  daysUntilExam: number | null;
}

/** A topic the student is currently scoring low on, derived from their recent sessions. */
export interface DerivedWeakTopic {
  id: string;
  subject: string; // '' when the topic came from a multi-subject paper
  topic: string;
  averageScore: number;
  questionsAttempted: number;
  status: WeakTopicStatus;
}

// ─── Performance / Analytics ───────────────────────────────────────────────────

// Built by buildPerformance() (utils/performance.util.ts) from the sessions in the chosen time window and
// exam / subject filters, plus the streak numbers and study heatmap added by the service.
export type StudentPerformance = Omit<PerformanceResult, 'overall'> & {
  overall: PerformanceResult['overall'] & {
    streak: number;
    bestStreak: number;
  };
  studyHeatmap: {
    date: string;
    count: number; // sessions that day
    minutesStudied: number;
  }[];
};

// ─── Streak info ───────────────────────────────────────────────────────────────

export interface StreakInfo {
  currentStreak: number;
  longestStreak: number;
  lastStudyDate: Date | null;
  shields: number;
  milestones: {
    day3: boolean;
    day7: boolean;
    day14: boolean;
    day30: boolean;
    day100: boolean;
  };
  todayComplete: boolean;
}

// ─── Leaderboard entry ─────────────────────────────────────────────────────────

export interface LeaderboardEntry {
  rank: number;
  studentProfileId: string;
  name: string;
  avatarUrl: string | null;
  totalXp: number;
  level: number;
  levelTitle: string;
  currentStreak: number;
  averageScore: number;
  isCurrentUser: boolean;
  // Only populated for the monthly leaderboard — XP earned within the
  // current calendar month (vs totalXp, which is all-time).
  periodXp?: number;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  currentUserEntry: LeaderboardEntry | null;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  // Present for the monthly leaderboard — when the current month's
  // standings reset, and whether the requesting user even qualifies to
  // appear on it (has an active paid subscription).
  period?: 'all-time' | 'monthly';
  periodResetsAt?: Date;
  requiresSubscription?: boolean;
}
