import { BadRequestException } from '@nestjs/common';

/** A rule or input problem the admin/student can act on (always a 400, never a 500). */
export class ChallengeInputError extends BadRequestException {}

// Plain strings (not Postgres enums): adding a state later needs no enum migration.
export const ChallengeStatus = {
  DRAFT: 'draft', // being built by an admin; invisible to students
  SCHEDULED: 'scheduled', // published; students can join; not started yet
  LIVE: 'live', // inside its window; students can attempt
  FINALIZING: 'finalizing', // window closed; ranking/prizes being computed (a claim marker for multi-instance safety)
  COMPLETED: 'completed', // results and winners are final
  CANCELLED: 'cancelled',
} as const;
export type ChallengeStatus = (typeof ChallengeStatus)[keyof typeof ChallengeStatus];

export const EntryStatus = {
  JOINED: 'joined', // registered, has not started
  IN_PROGRESS: 'in_progress', // timer is running
  SUBMITTED: 'submitted',
  DISQUALIFIED: 'disqualified',
} as const;
export type EntryStatus = (typeof EntryStatus)[keyof typeof EntryStatus];

export const PrizeStatus = {
  NONE: 'none',
  PENDING: 'pending', // earned, not yet paid out
  PAID: 'paid',
  FORFEITED: 'forfeited',
} as const;
export type PrizeStatus = (typeof PrizeStatus)[keyof typeof PrizeStatus];

export const CADENCES = ['one_off', 'weekly', 'monthly', 'yearly', 'custom'] as const;
export type Cadence = (typeof CADENCES)[number];

export const RECURRENCES = ['none', 'weekly', 'monthly', 'yearly'] as const;
export type Recurrence = (typeof RECURRENCES)[number];

export const THEMES = ['emerald', 'gold', 'violet', 'rose', 'sky'] as const;
export type Theme = (typeof THEMES)[number];

export type LeaderboardVisibility = 'live' | 'after_close';
export type Audience = 'targeted' | 'all';

export interface PrizeTier {
  rank: number;
  /** What the winner gets, e.g. "₦50,000 cash" or "1 year Premium". */
  title: string;
  description?: string;
  /** Optional cash value in naira, used only to show the total prize pool. */
  amountNaira?: number;
}

/**
 * A question frozen at the moment of publishing. A live challenge never changes under the students'
 * feet if someone edits the question bank afterwards, and grading needs no joins.
 */
export interface QuestionSnapshot {
  questionText: string;
  imageUrl: string | null;
  passageText: string | null;
  options: { label: string; text: string; imageUrl?: string | null }[];
  correctLabel: string;
  explanation: string | null;
  subject: string;
  topic: string | null;
  difficulty: string;
  year: number | null;
}

export interface AutoPickFilters {
  examType?: string;
  subjects?: string[];
  difficulties?: string[];
  years?: number[];
  topics?: string[];
  count: number;
}

export interface NotifiedFlags {
  announced?: boolean;
  start24?: boolean;
  start1?: boolean;
  live?: boolean;
  end1?: boolean;
  results?: boolean;
}

export const LIMITS = {
  minQuestions: 3,
  maxQuestions: 100,
  minDurationMin: 1,
  maxDurationMin: 240,
  maxPrizeTiers: 10,
  /** A late answer within this window of the deadline is still accepted (network latency). */
  answerGraceMs: 5_000,
  /** An unsubmitted attempt is auto-submitted this long after its deadline. */
  autoSubmitGraceMs: 15_000,
} as const;
