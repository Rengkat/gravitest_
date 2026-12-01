// Pure rules for "Who Wants to Be a Scholar?" — no Nest/TypeORM imports so it
// can be unit-tested in isolation. Everything an admin can configure is
// described by ScholarSettings; the server snapshots it onto each session at
// start so an admin edit never changes a game that is already in progress.

export type WalkAwayMode = 'guaranteed' | 'current';
export type ScholarStatus = 'active' | 'maintenance';

export interface ScholarLifelineToggles {
  ll50: boolean;
  phone: boolean;
  crowd: boolean;
  skip: boolean;
}

export interface ScholarSettings {
  status: ScholarStatus;
  questionsPerGame: number;
  /** Seconds per question. 0 = untimed. */
  timePerQuestionSec: number;
  /** One prize (₦) per question, ascending. Length === questionsPerGame. */
  prizeLadder: number[];
  /** 0-based question indexes that lock in a guaranteed prize. */
  milestoneIndexes: number[];
  lifelines: ScholarLifelineToggles;
  /** Easy → medium → hard across the game (uses each question's DB difficulty). */
  difficultyProgression: boolean;
  /** What quitting pays: the last milestone (sample behaviour) or the current prize. */
  walkAwayPays: WalkAwayMode;
  leaderboardEnabled: boolean;
  /** null = every subject that has enough playable questions. */
  enabledSubjects: string[] | null;
  /** XP = max(minXp, round(prize / xpPrizeDivisor)). */
  xpPrizeDivisor: number;
  minXp: number;
  /** Default for the player's sound toggle (players can still mute). */
  soundDefaultOn: boolean;
}

export const DEFAULT_PRIZE_LADDER = [
  500, 1000, 2000, 3000, 5000, 7500, 10000, 12500, 15000, 25000, 50000, 100000,
  250000, 500000, 1000000,
];

export const DEFAULT_SCHOLAR_SETTINGS: ScholarSettings = {
  status: 'active',
  questionsPerGame: 15,
  timePerQuestionSec: 60,
  prizeLadder: DEFAULT_PRIZE_LADDER,
  milestoneIndexes: [4, 9, 14],
  lifelines: { ll50: true, phone: true, crowd: true, skip: true },
  difficultyProgression: true,
  walkAwayPays: 'guaranteed',
  leaderboardEnabled: true,
  enabledSubjects: null,
  xpPrizeDivisor: 1000,
  minXp: 5,
  soundDefaultOn: true,
};

export const SCHOLAR_LIMITS = {
  minQuestions: 5,
  maxQuestions: 30,
  minTimeSec: 10,
  maxTimeSec: 300,
  maxPrize: 1_000_000_000,
} as const;

/** Merge stored (possibly partial / older) settings over the defaults. */
export function mergeSettings(stored: Partial<ScholarSettings> | null | undefined): ScholarSettings {
  const s = stored ?? {};
  return {
    ...DEFAULT_SCHOLAR_SETTINGS,
    ...s,
    lifelines: { ...DEFAULT_SCHOLAR_SETTINGS.lifelines, ...(s.lifelines ?? {}) },
  };
}

/** Returns a list of human-readable problems; empty = valid. */
export function validateSettings(s: ScholarSettings): string[] {
  const errs: string[] = [];
  const L = SCHOLAR_LIMITS;
  if (!Number.isInteger(s.questionsPerGame) || s.questionsPerGame < L.minQuestions || s.questionsPerGame > L.maxQuestions) {
    errs.push(`Questions per game must be a whole number between ${L.minQuestions} and ${L.maxQuestions}.`);
  }
  if (!Number.isInteger(s.timePerQuestionSec) || (s.timePerQuestionSec !== 0 && (s.timePerQuestionSec < L.minTimeSec || s.timePerQuestionSec > L.maxTimeSec))) {
    errs.push(`Time per question must be 0 (untimed) or between ${L.minTimeSec} and ${L.maxTimeSec} seconds.`);
  }
  if (!Array.isArray(s.prizeLadder) || s.prizeLadder.length !== s.questionsPerGame) {
    errs.push('The prize ladder needs exactly one prize per question.');
  } else {
    if (s.prizeLadder.some((p) => !Number.isInteger(p) || p < 0 || p > L.maxPrize)) {
      errs.push('Every prize must be a whole number of naira (0 or more).');
    }
    for (let i = 1; i < s.prizeLadder.length; i++) {
      if (s.prizeLadder[i] <= s.prizeLadder[i - 1]) {
        errs.push('Prizes must increase on every question.');
        break;
      }
    }
  }
  if (!Array.isArray(s.milestoneIndexes) || s.milestoneIndexes.some((m) => !Number.isInteger(m) || m < 0 || m >= s.questionsPerGame)) {
    errs.push('Each milestone must be a question inside the game.');
  } else if (new Set(s.milestoneIndexes).size !== s.milestoneIndexes.length) {
    errs.push('Milestones must be unique.');
  }
  if (s.walkAwayPays !== 'guaranteed' && s.walkAwayPays !== 'current') errs.push('Walk-away setting is invalid.');
  if (s.status !== 'active' && s.status !== 'maintenance') errs.push('Status is invalid.');
  if (!Number.isInteger(s.xpPrizeDivisor) || s.xpPrizeDivisor < 1) errs.push('XP divisor must be 1 or more.');
  if (!Number.isInteger(s.minXp) || s.minXp < 0) errs.push('Minimum XP cannot be negative.');
  if (s.enabledSubjects !== null && (!Array.isArray(s.enabledSubjects) || s.enabledSubjects.some((x) => typeof x !== 'string'))) {
    errs.push('Enabled subjects must be a list of subjects or empty for all.');
  }
  return errs;
}

/** Prize locked in by milestones for a player who is currently ON question `currentIndex` (0-based). */
export function guaranteedPrize(ladder: number[], milestones: number[], currentIndex: number): number {
  const reached = milestones.filter((m) => currentIndex > m).sort((a, b) => b - a);
  return reached.length ? ladder[reached[0]] : 0;
}

/** Prize for walking away while ON question `currentIndex`. */
export function walkAwayPrize(
  ladder: number[],
  milestones: number[],
  currentIndex: number,
  mode: WalkAwayMode,
): number {
  if (mode === 'current') return currentIndex > 0 ? ladder[currentIndex - 1] : 0;
  return guaranteedPrize(ladder, milestones, currentIndex);
}

export function xpForPrize(prize: number, divisor: number, minXp: number): number {
  return Math.max(minXp, Math.round(prize / divisor));
}

export type Tier = 'easy' | 'medium' | 'hard';

/** Tier of each question slot: first third easy, middle third medium, rest hard. */
export function tierForIndex(index: number, total: number): Tier {
  const third = total / 3;
  if (index < Math.round(third)) return 'easy';
  if (index < Math.round(third * 2)) return 'medium';
  return 'hard';
}

/** How many questions of each tier a game of `total` slots needs. */
export function tierCounts(total: number): Record<Tier, number> {
  const c: Record<Tier, number> = { easy: 0, medium: 0, hard: 0 };
  for (let i = 0; i < total; i++) c[tierForIndex(i, total)]++;
  return c;
}

/**
 * Plans which tier each slot should draw from, falling back to neighbouring
 * tiers when a subject lacks enough questions in one (so a subject with only
 * "medium" questions still makes a full game). Returns null when the subject
 * simply does not have `total` playable questions overall.
 */
export function planTiers(available: Record<Tier, number>, total: number): Tier[] | null {
  if (available.easy + available.medium + available.hard < total) return null;
  const left = { ...available };
  const order: Record<Tier, Tier[]> = {
    easy: ['easy', 'medium', 'hard'],
    medium: ['medium', 'easy', 'hard'],
    hard: ['hard', 'medium', 'easy'],
  };
  const plan: Tier[] = [];
  for (let i = 0; i < total; i++) {
    const want = tierForIndex(i, total);
    const use = order[want].find((t) => left[t] > 0);
    if (!use) return null;
    left[use]--;
    plan.push(use);
  }
  return plan;
}

/** Fisher–Yates; rng injectable for tests. */
export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const b = [...arr];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** 50:50 — removes two wrong labels (or fewer if the question has <4 options). */
export function fiftyFifty(labels: string[], correct: string, rng: () => number = Math.random): string[] {
  const wrong = labels.filter((l) => l !== correct);
  const removeCount = Math.min(2, Math.max(0, wrong.length - 1));
  return shuffle(wrong, rng).slice(0, removeCount);
}

/** Phone a Friend — same shape as the prototype: always the right option, 65–84% "sure". */
export function phoneHint(correct: string, rng: () => number = Math.random): { label: string; confidence: number } {
  return { label: correct, confidence: Math.floor(rng() * 20) + 65 };
}

/** Ask the Audience — correct option gets 53–76%, the remainder is split among the others (sums to 100). */
export function audiencePoll(
  labels: string[],
  correct: string,
  removed: string[] = [],
  rng: () => number = Math.random,
): Record<string, number> {
  const live = labels.filter((l) => !removed.includes(l));
  const correctPct = live.length === 1 ? 100 : Math.floor(rng() * 24) + 53;
  const others = live.filter((l) => l !== correct);
  const out: Record<string, number> = {};
  for (const l of labels) out[l] = 0;
  out[correct] = correctPct;
  let rest = 100 - correctPct;
  others.forEach((l, i) => {
    if (i === others.length - 1) {
      out[l] = rest;
    } else {
      const share = Math.max(1, Math.floor(rng() * (rest / (others.length - i))));
      out[l] = share;
      rest -= share;
    }
  });
  return out;
}

/**
 * Seconds left given a server-recorded question start, clamped to 0..limit. 0-limit = untimed (null).
 * The start may sit slightly in the future (see QUESTION_CLOCK_DELAY_MS), hence the upper clamp.
 */
export function secondsRemaining(startedAt: Date, limitSec: number, now: Date = new Date()): number | null {
  if (limitSec <= 0) return null;
  const elapsed = (now.getTime() - startedAt.getTime()) / 1000;
  return Math.min(limitSec, Math.max(0, Math.ceil(limitSec - elapsed)));
}

/**
 * The clock for a question starts a moment AFTER the server hands it out, because the client plays
 * its reveal/transition animation first. Without this, players would lose those seconds from the
 * next question — and a late click could be wrongly judged a timeout.
 */
export const QUESTION_CLOCK_DELAY_MS = {
  start: 1000, // first question: just the request round-trip
  next: 3000, // after a correct answer (reveal + toast, or the longer milestone celebration)
  swap: 500, // Skip: the question is shown at once
} as const;

/** Network grace so a last-second click isn't rejected as a timeout. */
export const TIMEOUT_GRACE_MS = 3000;

export function hasTimedOut(startedAt: Date, limitSec: number, now: Date = new Date()): boolean {
  if (limitSec <= 0) return false;
  return now.getTime() - startedAt.getTime() > limitSec * 1000 + TIMEOUT_GRACE_MS;
}
