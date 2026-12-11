// Daily streak rules (pure, no Nest/TypeORM imports so it is trivially testable).
//
// Model: every day a student earns "streak points". Reaching `dayThreshold`
// points makes the day count towards the streak. A CBT/exam is worth a full day
// on its own; games, library videos/audio and reading are lighter, so a student
// needs a combination (e.g. a game + a video). All numbers are admin-editable.

export interface StreakRules {
  enabled: boolean;
  dayThreshold: number;
  examPoints: number;
  gamePoints: number;
  mediaPoints: number;
  mediaMinSeconds: number;
  readingPoints: number;
  readingMinSeconds: number;
  /** Max points one light source (games / media / reading) can add per day. */
  perSourceCap: number;
}

export const DEFAULT_STREAK_RULES: StreakRules = {
  enabled: true,
  dayThreshold: 100,
  examPoints: 100,
  gamePoints: 50,
  mediaPoints: 50,
  mediaMinSeconds: 180,
  readingPoints: 50,
  readingMinSeconds: 180,
  perSourceCap: 100,
};

export type EngagementSource = 'game' | 'media' | 'reading';

export interface ItemProgress {
  s: number; // seconds credited
  t: number; // epoch ms of the last accepted beat
}

export interface Engagement {
  exam?: boolean;
  games?: number; // qualifying game sessions today
  media?: Record<string, ItemProgress>;
  reading?: Record<string, ItemProgress>;
}

export interface PointParts {
  exam: number;
  games: number;
  media: number;
  reading: number;
}

/** Longest single heartbeat we will credit, and the max distinct items tracked per day. */
export const MAX_BEAT_SECONDS = 60;
export const MAX_ITEMS_PER_SOURCE = 40;
/** Network jitter allowance when comparing a beat with the wall clock. */
const CLOCK_SLACK_SECONDS = 5;

const LIMITS: Record<keyof StreakRules, [number, number]> = {
  enabled: [0, 1],
  dayThreshold: [1, 1000],
  examPoints: [0, 1000],
  gamePoints: [0, 1000],
  mediaPoints: [0, 1000],
  mediaMinSeconds: [30, 7200],
  readingPoints: [0, 1000],
  readingMinSeconds: [30, 7200],
  perSourceCap: [0, 1000],
};

/** Stored values merged over defaults; junk/out-of-range values fall back to defaults. */
export function mergeStreakRules(raw: unknown): StreakRules {
  const out: StreakRules = { ...DEFAULT_STREAK_RULES };
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  if (typeof src.enabled === 'boolean') out.enabled = src.enabled;
  for (const key of Object.keys(LIMITS) as (keyof StreakRules)[]) {
    if (key === 'enabled') continue;
    const v = src[key];
    if (typeof v === 'number' && Number.isFinite(v)) {
      const [lo, hi] = LIMITS[key];
      if (v >= lo && v <= hi) (out[key] as number) = Math.round(v);
    }
  }
  return out;
}

/** Human-readable problems (empty = valid). Used for admin edits. */
export function validateStreakRules(r: StreakRules): string[] {
  const p: string[] = [];
  for (const key of Object.keys(LIMITS) as (keyof StreakRules)[]) {
    if (key === 'enabled') continue;
    const [lo, hi] = LIMITS[key];
    const v = r[key] as number;
    if (!Number.isInteger(v) || v < lo || v > hi)
      p.push(`${key} must be a whole number between ${lo} and ${hi}`);
  }
  if (r.examPoints < r.dayThreshold) {
    p.push(
      'examPoints should be at least dayThreshold so a CBT alone keeps the streak',
    );
  }
  const best = Math.max(
    r.perSourceCap > 0 ? Math.min(r.gamePoints, r.perSourceCap) : 0,
    0,
  );
  const reachable =
    Math.min(r.perSourceCap, Math.max(r.gamePoints, 0) * 50) +
    Math.min(
      r.perSourceCap,
      Math.max(r.mediaPoints, 0) * MAX_ITEMS_PER_SOURCE,
    ) +
    Math.min(
      r.perSourceCap,
      Math.max(r.readingPoints, 0) * MAX_ITEMS_PER_SOURCE,
    );
  if (
    best >= 0 &&
    reachable < r.dayThreshold &&
    r.examPoints < r.dayThreshold
  ) {
    p.push('dayThreshold can never be reached with these values');
  }
  return p;
}

export function normaliseEngagement(raw: unknown): Engagement {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const out: Engagement = {};
  if (src.exam === true) out.exam = true;
  if (typeof src.games === 'number' && src.games > 0)
    out.games = Math.floor(src.games);
  for (const k of ['media', 'reading'] as const) {
    const m = src[k];
    if (m && typeof m === 'object') {
      const items: Record<string, ItemProgress> = {};
      for (const [id, v] of Object.entries(m as Record<string, unknown>).slice(
        0,
        MAX_ITEMS_PER_SOURCE,
      )) {
        const o = v as { s?: unknown; t?: unknown };
        if (o && typeof o.s === 'number' && o.s > 0) {
          items[id] = {
            s: Math.floor(o.s),
            t: typeof o.t === 'number' ? o.t : 0,
          };
        }
      }
      if (Object.keys(items).length) out[k] = items;
    }
  }
  return out;
}

export function markExam(e: Engagement): Engagement {
  return { ...e, exam: true };
}

export function addGame(e: Engagement): Engagement {
  return { ...e, games: (e.games ?? 0) + 1 };
}

/**
 * Credit watch/read seconds to one item. A client says "I spent N seconds"; we
 * never trust that fully: at most MAX_BEAT_SECONDS per beat, and no more than the
 * wall-clock time since the previous accepted beat for that item (+ slack).
 */
export function addSeconds(
  e: Engagement,
  source: 'media' | 'reading',
  refId: string,
  seconds: number,
  nowMs: number,
): { engagement: Engagement; credited: number } {
  const map = { ...(e[source] ?? {}) };
  const prev = map[refId];
  if (!prev && Object.keys(map).length >= MAX_ITEMS_PER_SOURCE)
    return { engagement: e, credited: 0 };
  let credited = Math.min(Math.max(Math.floor(seconds), 0), MAX_BEAT_SECONDS);
  if (prev && prev.t > 0) {
    const elapsed = Math.max(0, Math.floor((nowMs - prev.t) / 1000));
    credited = Math.min(credited, elapsed + CLOCK_SLACK_SECONDS);
  }
  if (credited <= 0) return { engagement: e, credited: 0 };
  map[refId] = { s: (prev?.s ?? 0) + credited, t: nowMs };
  return { engagement: { ...e, [source]: map }, credited };
}

export function computePoints(
  e: Engagement,
  r: StreakRules,
): { total: number; parts: PointParts } {
  const cap = (n: number) => Math.min(n, r.perSourceCap);
  const qualified = (
    m: Record<string, ItemProgress> | undefined,
    min: number,
  ) => Object.values(m ?? {}).filter((i) => i.s >= min).length;
  const parts: PointParts = {
    exam: e.exam ? r.examPoints : 0,
    games: cap((e.games ?? 0) * r.gamePoints),
    media: cap(qualified(e.media, r.mediaMinSeconds) * r.mediaPoints),
    reading: cap(qualified(e.reading, r.readingMinSeconds) * r.readingPoints),
  };
  return {
    total: parts.exam + parts.games + parts.media + parts.reading,
    parts,
  };
}

export function dayCounts(total: number, r: StreakRules): boolean {
  return r.enabled && total >= r.dayThreshold;
}
