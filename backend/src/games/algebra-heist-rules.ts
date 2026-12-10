// Pure rules for Biodun's Algebra Heist: settings, clocks, scoring, tile banks, equation
// selection and a small algebra checker. No Nest/TypeORM imports so it is trivially testable.

export type HeistClass = 'JSS1' | 'JSS2' | 'JSS3' | 'SSS1' | 'SSS2' | 'SSS3';
export type HeistStatus = 'active' | 'beta' | 'maintenance' | 'disabled';

export const HEIST_CLASSES: HeistClass[] = ['JSS1', 'JSS2', 'JSS3', 'SSS1', 'SSS2', 'SSS3'];

export const HEIST_CLASS_INFO: Record<
  HeistClass,
  { description: string; difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert' }
> = {
  JSS1: { description: 'Simple Equations', difficulty: 'Easy' },
  JSS2: { description: '2-step Equations', difficulty: 'Easy' },
  JSS3: { description: 'Brackets', difficulty: 'Medium' },
  SSS1: { description: 'Linear + Brackets', difficulty: 'Medium' },
  SSS2: { description: 'Fractions', difficulty: 'Hard' },
  SSS3: { description: 'Quadratics', difficulty: 'Expert' },
};

export interface HeistSettings {
  status: HeistStatus;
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

export const DEFAULT_HEIST_SETTINGS: HeistSettings = {
  status: 'active',
  title: "Biodun's Algebra Heist",
  tagline: 'Solve the equations. Open the doors. Outrun the monster.',
  roomCount: 5,
  doorsPerRoom: 5,
  rooms: [
    { name: 'Storage Corridor', emoji: '📦' },
    { name: 'Wiring Vault', emoji: '🔌' },
    { name: 'Archive Wing', emoji: '📜' },
    { name: 'Security Deck', emoji: '🛰️' },
    { name: 'Final Escape Hall', emoji: '🌟' },
    { name: 'Reactor Core', emoji: '☢️' },
    { name: 'Server Spine', emoji: '🖥️' },
    { name: 'Rooftop Exit', emoji: '🚁' },
  ],
  roomTimes: [65, 58, 52, 46, 40, 38, 36, 34],
  extraSecondsPerStep: 5,
  maxWrongTiles: 2,
  maxTimeouts: 2,
  wrongTilePenaltySec: 4,
  maxHints: 3,
  hintPenaltySec: 6,
  extraDecoys: 2,
  scoring: { doorBase: 5, timeBonusDivisor: 10, streakBonus: 2, roomClearBonus: 25 },
  xpScoreDivisor: 10,
  minXp: 5,
  leaderboardEnabled: true,
  soundDefaultOn: true,
};

const STATUSES: HeistStatus[] = ['active', 'beta', 'maintenance', 'disabled'];

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const int = (n: unknown): n is number => isNum(n) && Number.isInteger(n);

/** Stored/submitted JSON merged over the defaults. Unknown or wrongly-typed fields fall back; validation is separate. */
export function mergeHeistSettings(raw: unknown): HeistSettings {
  const d = DEFAULT_HEIST_SETTINGS;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (k: keyof HeistSettings, fallback: number): number => (isNum(r[k]) ? (r[k] as number) : fallback);
  const sc = (r.scoring && typeof r.scoring === 'object' ? r.scoring : {}) as Record<string, unknown>;
  const rooms = Array.isArray(r.rooms)
    ? (r.rooms as unknown[]).map((x, i) => {
        const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
        return {
          name: typeof o.name === 'string' ? o.name : (d.rooms[i]?.name ?? `Room ${i + 1}`),
          emoji: typeof o.emoji === 'string' ? o.emoji : (d.rooms[i]?.emoji ?? '🚪'),
        };
      })
    : d.rooms.map((x) => ({ ...x }));
  const roomTimes = Array.isArray(r.roomTimes)
    ? (r.roomTimes as unknown[]).map((x, i) => (isNum(x) ? x : d.roomTimes[i] ?? 40))
    : [...d.roomTimes];
  const n = (v: unknown, f: number) => (isNum(v) ? v : f);
  return {
    status: STATUSES.includes(r.status as HeistStatus) ? (r.status as HeistStatus) : d.status,
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : d.title,
    tagline: typeof r.tagline === 'string' ? r.tagline : d.tagline,
    roomCount: num('roomCount', d.roomCount),
    doorsPerRoom: num('doorsPerRoom', d.doorsPerRoom),
    rooms,
    roomTimes,
    extraSecondsPerStep: num('extraSecondsPerStep', d.extraSecondsPerStep),
    maxWrongTiles: num('maxWrongTiles', d.maxWrongTiles),
    maxTimeouts: num('maxTimeouts', d.maxTimeouts),
    wrongTilePenaltySec: num('wrongTilePenaltySec', d.wrongTilePenaltySec),
    maxHints: num('maxHints', d.maxHints),
    hintPenaltySec: num('hintPenaltySec', d.hintPenaltySec),
    extraDecoys: num('extraDecoys', d.extraDecoys),
    scoring: {
      doorBase: n(sc.doorBase, d.scoring.doorBase),
      timeBonusDivisor: n(sc.timeBonusDivisor, d.scoring.timeBonusDivisor),
      streakBonus: n(sc.streakBonus, d.scoring.streakBonus),
      roomClearBonus: n(sc.roomClearBonus, d.scoring.roomClearBonus),
    },
    xpScoreDivisor: num('xpScoreDivisor', d.xpScoreDivisor),
    minXp: num('minXp', d.minXp),
    leaderboardEnabled: typeof r.leaderboardEnabled === 'boolean' ? r.leaderboardEnabled : d.leaderboardEnabled,
    soundDefaultOn: typeof r.soundDefaultOn === 'boolean' ? r.soundDefaultOn : d.soundDefaultOn,
  };
}

/** Every problem with these settings, in plain language (empty = valid). */
export function validateHeistSettings(s: HeistSettings): string[] {
  const e: string[] = [];
  const range = (label: string, v: unknown, min: number, max: number) => {
    if (!int(v) || v < min || v > max) e.push(`${label} must be a whole number from ${min} to ${max}.`);
  };
  if (!STATUSES.includes(s.status)) e.push('Status is not valid.');
  if (!s.title.trim() || s.title.length > 80) e.push('The title must be 1–80 characters.');
  if (s.tagline.length > 160) e.push('The tagline can be at most 160 characters.');
  range('Rooms', s.roomCount, 3, 8);
  range('Doors per room', s.doorsPerRoom, 3, 8);
  if (!Array.isArray(s.rooms) || s.rooms.length < s.roomCount) {
    e.push('Every room needs a name.');
  } else {
    s.rooms.slice(0, s.roomCount).forEach((r, i) => {
      if (!r.name.trim() || r.name.length > 40) e.push(`Room ${i + 1}: the name must be 1–40 characters.`);
      if (!r.emoji.trim() || r.emoji.length > 8) e.push(`Room ${i + 1}: add a short emoji.`);
    });
  }
  if (!Array.isArray(s.roomTimes) || s.roomTimes.length < s.roomCount) {
    e.push('Every room needs a clock.');
  } else {
    s.roomTimes.slice(0, s.roomCount).forEach((t, i) => {
      if (!int(t) || t < 15 || t > 300) e.push(`Room ${i + 1}: the clock must be 15–300 seconds.`);
    });
  }
  range('Extra seconds per step', s.extraSecondsPerStep, 0, 30);
  range('Wrong tiles allowed', s.maxWrongTiles, 1, 5);
  range('Timeouts allowed', s.maxTimeouts, 1, 5);
  range('Wrong-tile penalty', s.wrongTilePenaltySec, 0, 20);
  range('Hints per game', s.maxHints, 0, 10);
  range('Hint penalty', s.hintPenaltySec, 0, 30);
  range('Extra decoys', s.extraDecoys, 0, 4);
  range('Door base points', s.scoring.doorBase, 0, 1000);
  range('Time bonus divisor', s.scoring.timeBonusDivisor, 1, 120);
  range('Streak bonus', s.scoring.streakBonus, 0, 500);
  range('Room clear bonus', s.scoring.roomClearBonus, 0, 5000);
  range('XP score divisor', s.xpScoreDivisor, 1, 1000);
  range('Minimum XP', s.minXp, 0, 500);
  return e;
}

// ── clocks, scoring, danger ────────────────────────────────────────────────

/** Full clock for one door (room is 1-based). */
export function doorTimeSec(cfg: HeistSettings, room: number, stepCount: number): number {
  const base = cfg.roomTimes[room - 1] ?? cfg.roomTimes[cfg.roomTimes.length - 1] ?? 40;
  return base + Math.max(0, stepCount - 1) * cfg.extraSecondsPerStep;
}

export function secondsLeftOf(startedAt: Date, limitSec: number, now: Date, penaltySec = 0): number {
  const elapsed = (now.getTime() - startedAt.getTime()) / 1000 + penaltySec;
  return Math.max(0, Math.ceil(limitSec - elapsed));
}

/** The clock is expired once it reaches zero (a small grace covers latency and clock rounding). */
export function isDoorExpired(startedAt: Date, limitSec: number, now: Date, penaltySec: number, graceMs = 1500): boolean {
  const elapsedMs = now.getTime() - startedAt.getTime() + penaltySec * 1000;
  return elapsedMs >= limitSec * 1000 + graceMs;
}

/** The client asks for a timeout at 0:00: believable only if the clock really ran down (to within 1.5 s). */
export function isTimeoutBelievable(startedAt: Date, limitSec: number, now: Date, penaltySec: number): boolean {
  const elapsedMs = now.getTime() - startedAt.getTime() + penaltySec * 1000;
  return elapsedMs >= limitSec * 1000 - 1500;
}

export function scoreForDoor(cfg: HeistSettings, secondsLeft: number, newStreak: number): number {
  const sc = cfg.scoring;
  return sc.doorBase + Math.floor(Math.max(0, secondsLeft) / Math.max(1, sc.timeBonusDivisor)) + newStreak * sc.streakBonus;
}

export function xpForScore(cfg: HeistSettings, score: number, doorsSolved: number): number {
  if (doorsSolved <= 0) return 0;
  return Math.max(cfg.minXp, Math.round(score / Math.max(1, cfg.xpScoreDivisor)));
}

/** Baseline monster closeness (0..0.9): the client adds a creep over the clock on top. */
export function dangerOf(cfg: HeistSettings, timeouts: number, wrongTries: number): number {
  const fromTimeouts = (timeouts / Math.max(1, cfg.maxTimeouts)) * 0.55;
  const fromTiles = (wrongTries / Math.max(1, cfg.maxWrongTiles)) * 0.25;
  return Math.min(0.9, Math.round((fromTimeouts + fromTiles) * 100) / 100);
}

// ── randomness helpers ─────────────────────────────────────────────────────

export function shuffle<T>(list: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The tile bank for one door: its own steps, its distractors, and up to `extraDecoys` correct steps
 * borrowed from the other doors in the room (never a tile that is already one of this door's steps).
 * Every tile text appears once.
 */
export function buildTileBank(
  steps: string[],
  distractors: string[],
  otherDoorSteps: string[][],
  extraDecoys: number,
  rng: () => number = Math.random,
): string[] {
  const own = new Set(steps);
  const base = [...steps, ...distractors.filter((d) => !own.has(d))];
  const have = new Set(base);
  const borrowed: string[] = [];
  for (const v of shuffle(otherDoorSteps.flat(), rng)) {
    if (borrowed.length >= extraDecoys) break;
    if (!have.has(v)) {
      have.add(v);
      borrowed.push(v);
    }
  }
  return shuffle([...base, ...borrowed], rng);
}

export const equationKey = (e: string): string => e.toLowerCase().replace(/\s+/g, '');

/**
 * Choose `count` distinct equations (distinct by normalised text) for one room, preferring ones the
 * player has not been dealt recently. `fallback` rows (adjacent rooms of the same class) top the list
 * up when the room's own pool is short.
 */
export function selectEquations<T extends { id: string; equation: string }>(
  pool: T[],
  fallback: T[],
  count: number,
  recentIds: ReadonlySet<string>,
  rng: () => number = Math.random,
): T[] {
  const out: T[] = [];
  const keys = new Set<string>();
  const take = (rows: T[]) => {
    const ordered = [...shuffle(rows.filter((r) => !recentIds.has(r.id)), rng), ...shuffle(rows.filter((r) => recentIds.has(r.id)), rng)];
    for (const r of ordered) {
      if (out.length >= count) return;
      const k = equationKey(r.equation);
      if (keys.has(k)) continue;
      keys.add(k);
      out.push(r);
    }
  };
  take(pool);
  if (out.length < count) take(fallback);
  return out;
}

// ── algebra checker (best-effort, for the admin "check" endpoint) ──────────

function toJs(s: string): string {
  return s
    .replace(/²/g, '**2')
    .replace(/\s+/g, '')
    .replace(/(\d|\))(x|\()/g, '$1*$2')
    .replace(/\)(\d)/g, ')*$1')
    .replace(/x(\()/g, 'x*$1')
    .replace(/\)\(/g, ')*(');
}

const SAFE = /^[0-9x+\-*/().*]*$/;

function holds(eq: string, x: number): boolean | null {
  const parts = eq.split('=');
  if (parts.length !== 2) return null;
  const [l, r] = parts.map(toJs);
  if (!SAFE.test(l) || !SAFE.test(r) || !l || !r) return null;
  try {
    const L = new Function('x', `return ${l}`)(x) as number;
    const R = new Function('x', `return ${r}`)(x) as number;
    if (!Number.isFinite(L) || !Number.isFinite(R)) return null;
    return Math.abs(L - R) < 1e-9;
  } catch {
    return null;
  }
}

/** Solutions of an equation in x over a small integer range (enough for school-level content). */
export function integerSolutions(eq: string): number[] | null {
  const out: number[] = [];
  let evaluated = 0;
  for (let x = -100; x <= 100; x++) {
    const h = holds(eq, x);
    if (h === null) continue;
    evaluated++;
    if (h) out.push(x);
  }
  return evaluated ? out : null;
}

/** Does every step hold for the equation's solution(s)? Returns plain-language warnings, never throws. */
export function checkAlgebra(equation: string, steps: string[]): { ok: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const sols = integerSolutions(equation);
  if (!sols) return { ok: true, warnings: ["Couldn't read this equation to check it automatically — double-check it yourself."] };
  if (!sols.length) return { ok: false, warnings: ['This equation has no whole-number solution between -100 and 100.'] };

  const last = steps[steps.length - 1] ?? '';
  const stated = last
    .replace(/^\s*x\s*=\s*/, '')
    .split(/\s+or\s+|,/)
    .map((t) => parseFloat(t.trim()))
    .filter((n) => !Number.isNaN(n));
  if (!/^\s*x\s*=/.test(last)) {
    warnings.push('The last step should state the answer, like "x = 4" or "x = 4 or 2".');
  } else if (stated.length !== sols.length || !sols.every((s) => stated.includes(s))) {
    warnings.push(`The final answer doesn't match the solution of the equation (${sols.map((s) => `x = ${s}`).join(' or ')}).`);
  }
  steps.slice(0, -1).forEach((st, i) => {
    if (/\bor\b/.test(st)) return;
    const results = sols.map((s) => holds(st, s));
    if (results.every((r) => r === null)) return; // can't evaluate (e.g. "(x+3)² = 0" patterns are handled; anything else is skipped)
    if (results.some((r) => r === false)) warnings.push(`Step ${i + 1} ("${st}") is not equivalent to the original equation.`);
  });
  return { ok: warnings.length === 0, warnings };
}

// ── admin input validation ─────────────────────────────────────────────────

export interface HeistEquationInput {
  equation: string;
  steps: string[];
  distractors: string[];
}

/** Trim every string the admin typed (tiles are compared exactly, so stray spaces would make a tile undroppable). */
export function cleanEquationInput<T extends HeistEquationInput>(input: T): T {
  return {
    ...input,
    equation: input.equation.trim(),
    steps: input.steps.map((s) => s.trim()),
    distractors: input.distractors.map((s) => s.trim()),
  };
}

/** Structural problems with an equation (empty = fine). Algebra correctness is checked separately, as a warning. */
export function validateEquationInput(input: HeistEquationInput): string[] {
  const e: string[] = [];
  if (input.equation.length < 3 || input.equation.length > 60) e.push('The equation must be 3–60 characters.');
  if (input.steps.length < 1 || input.steps.length > 4) e.push('Add 1–4 steps.');
  if (input.distractors.length < 2 || input.distractors.length > 6) e.push('Add 2–6 wrong tiles.');
  const tiles = [...input.steps, ...input.distractors];
  if (tiles.some((t) => t.length < 1 || t.length > 40)) e.push('Every tile must be 1–40 characters.');
  if (new Set(tiles).size !== tiles.length) e.push('Every tile (steps and wrong tiles) must be different.');
  return e;
}
