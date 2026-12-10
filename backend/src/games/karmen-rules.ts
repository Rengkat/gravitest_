// Pure rules for "Where is Madam Koi Koi?" — no Nest/TypeORM imports so it can
// be unit-tested in isolation. Everything an admin can tune lives in
// KarmenSettings; the server snapshots it onto each session at start so an
// admin edit never changes a game already in progress.

export type ClueField = 'clueCulture' | 'clueFood' | 'clueLandmark' | 'clueLanguage' | 'clueMineral';
export const CLUE_FIELDS: ClueField[] = ['clueCulture', 'clueFood', 'clueLandmark', 'clueLanguage', 'clueMineral'];

export type KarmenStatus = 'active' | 'maintenance';

export type AchievementRule =
  | { type: 'secondsLeftAtLeast'; value: number } // answered with at least N seconds still on the clock
  | { type: 'secondsLeftAtMost'; value: number } // answered with N seconds or fewer left
  | { type: 'streakAtLeast'; value: number }
  | { type: 'gameWon' };

export interface AchievementDef {
  key: string;
  name: string;
  description: string;
  rule: AchievementRule;
}

export interface KarmenSettings {
  status: KarmenStatus;
  // Theme text (so the game can be renamed without a deploy)
  title: string;
  characterName: string;
  badge: string;
  subtitle: string;
  tagline: string;
  // Round setup
  /** States per game, INCLUDING the final chase when enabled. */
  gameLength: number;
  /** Seconds per clue. */
  timerSeconds: number;
  startLeads: number;
  startHints: number;
  /** Options shown per question (the correct state plus decoys). */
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
  /** An interrogation is offered on every Nth round (0 = never). */
  interrogationEvery: number;
  interrogationHintReward: number;
  finalChase: {
    enabled: boolean;
    clues: number;
    seconds: number;
    pointsPerCorrect: number;
    /** If the clock runs out, the chase still counts as won with at least this many correct. */
    passOnTimeout: number;
  };
  clueLabels: Record<ClueField, string>;
  /** Use {character} and {clue}. */
  clueTemplates: { round: string; final: string };
  achievements: AchievementDef[];
  xpScoreDivisor: number;
  minXp: number;
  /** How long the map "new sighting" card shows before the clue (ms). */
  mapIntroMs: number;
  /** How long the answer-reveal card shows before auto-advancing (ms). */
  revealMs: number;
  leaderboardEnabled: boolean;
  soundDefaultOn: boolean;
  /** Map presentation: the SVG viewBox the region paths were drawn in, and zone display names. */
  map: { viewBox: string; zoneNames: Record<string, string> };
}

export const DEFAULT_KARMEN_SETTINGS: KarmenSettings = {
  status: 'active',
  title: 'Where is Madam Koi Koi?',
  characterName: 'Madam Koi Koi',
  badge: 'Naija Cyber-Crime Unit',
  subtitle: 'A Geography Deduction Game',
  tagline:
    'She stole the Benin Bronze and is hiding across the states of Nigeria. Track her down before she escapes the country!',
  gameLength: 10,
  timerSeconds: 30,
  startLeads: 3,
  startHints: 3,
  choicesPerQuestion: 4,
  points: {
    correctBase: 100,
    timeBonusPerSecond: 3,
    streakEvery: 3,
    streakBonus: 300,
    wrongPenalty: 50,
    timeoutPenalty: 50,
    skipPenalty: 25,
  },
  interrogationEvery: 3,
  interrogationHintReward: 1,
  finalChase: { enabled: true, clues: 3, seconds: 60, pointsPerCorrect: 0, passOnTimeout: 2 },
  clueLabels: {
    clueCulture: 'Cultural Clue',
    clueFood: 'Food Intelligence',
    clueLandmark: 'Landmark Sighting',
    clueLanguage: 'Language Intercept',
    clueMineral: 'Mineral Trace',
  },
  clueTemplates: {
    round: '{character} was last seen in a place where\u2026 {clue}',
    final: '{character} is here because\u2026 {clue}',
  },
  achievements: [
    { key: 'lightning-tracker', name: 'Lightning Tracker', description: 'Beat the buzzer: answered with 5 seconds or less to spare.', rule: { type: 'secondsLeftAtMost', value: 5 } },
    { key: 'bronze-brain', name: 'Bronze Brain', description: 'Five correct answers in a row!', rule: { type: 'streakAtLeast', value: 5 } },
    { key: 'instant-intel', name: 'Instant Intel', description: 'Answered within 5 seconds of the clue appearing.', rule: { type: 'secondsLeftAtLeast', value: 25 } },
    { key: 'case-closed', name: 'Case Closed', description: 'Completed the full investigation!', rule: { type: 'gameWon' } },
  ],
  xpScoreDivisor: 20,
  minXp: 5,
  mapIntroMs: 2600,
  revealMs: 3400,
  leaderboardEnabled: true,
  soundDefaultOn: true,
  map: {
    viewBox: '0 0 744 600',
    zoneNames: {
      nw: 'North West',
      ne: 'North East',
      nc: 'North Central',
      sw: 'South West',
      se: 'South East',
      ss: 'South South',
    },
  },
};

export const KARMEN_LIMITS = {
  minLength: 3,
  maxLength: 20,
  minTimer: 10,
  maxTimer: 120,
  maxLeads: 10,
  maxHints: 20,
  minChoices: 3,
  maxChoices: 6,
  maxPoints: 100000,
} as const;

export function mergeKarmenSettings(stored: Partial<KarmenSettings> | null | undefined): KarmenSettings {
  const s = stored ?? {};
  const d = DEFAULT_KARMEN_SETTINGS;
  return {
    ...d,
    ...s,
    points: { ...d.points, ...(s.points ?? {}) },
    finalChase: { ...d.finalChase, ...(s.finalChase ?? {}) },
    clueLabels: { ...d.clueLabels, ...(s.clueLabels ?? {}) },
    clueTemplates: { ...d.clueTemplates, ...(s.clueTemplates ?? {}) },
    achievements: s.achievements ?? d.achievements,
    map: {
      viewBox: s.map?.viewBox ?? d.map.viewBox,
      zoneNames: { ...d.map.zoneNames, ...(s.map?.zoneNames ?? {}) },
    },
  };
}

/** Human-readable problems; empty = valid. */
export function validateKarmenSettings(s: KarmenSettings): string[] {
  const e: string[] = [];
  const L = KARMEN_LIMITS;
  const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
  const text = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

  if (s.status !== 'active' && s.status !== 'maintenance') e.push('Status is invalid.');
  if (!text(s.title, 80)) e.push('The game title is required (80 characters max).');
  if (!text(s.characterName, 60)) e.push('The character name is required (60 characters max).');
  if (!text(s.badge, 80)) e.push('The badge text is required.');
  if (!text(s.subtitle, 120)) e.push('The subtitle is required.');
  if (!text(s.tagline, 400)) e.push('The tagline is required (400 characters max).');

  if (!int(s.gameLength) || s.gameLength < L.minLength || s.gameLength > L.maxLength) {
    e.push(`States per game must be between ${L.minLength} and ${L.maxLength}.`);
  }
  if (!int(s.timerSeconds) || s.timerSeconds < L.minTimer || s.timerSeconds > L.maxTimer) {
    e.push(`Seconds per clue must be between ${L.minTimer} and ${L.maxTimer}.`);
  }
  if (!int(s.startLeads) || s.startLeads < 1 || s.startLeads > L.maxLeads) e.push(`Leads must be between 1 and ${L.maxLeads}.`);
  if (!int(s.startHints) || s.startHints < 0 || s.startHints > L.maxHints) e.push(`Hints must be between 0 and ${L.maxHints}.`);
  if (!int(s.choicesPerQuestion) || s.choicesPerQuestion < L.minChoices || s.choicesPerQuestion > L.maxChoices) {
    e.push(`Options per question must be between ${L.minChoices} and ${L.maxChoices}.`);
  }

  for (const [k, v] of Object.entries(s.points)) {
    if (!int(v) || v < 0 || v > L.maxPoints) e.push(`Points setting "${k}" must be a whole number between 0 and ${L.maxPoints}.`);
  }
  if (!int(s.points.streakEvery) || s.points.streakEvery < 1) e.push('Streak bonus must be every 1 or more correct answers.');

  if (!int(s.interrogationEvery) || s.interrogationEvery < 0 || s.interrogationEvery > s.gameLength) {
    e.push('Interrogation frequency must be 0 (off) or a round number inside the game.');
  }
  if (!int(s.interrogationHintReward) || s.interrogationHintReward < 0 || s.interrogationHintReward > 10) {
    e.push('Interrogation hint reward must be between 0 and 10.');
  }

  const f = s.finalChase;
  if (typeof f.enabled !== 'boolean') e.push('Final chase on/off is invalid.');
  if (!int(f.clues) || f.clues < 1 || f.clues > CLUE_FIELDS.length) e.push(`The final chase needs 1 to ${CLUE_FIELDS.length} clues.`);
  if (!int(f.seconds) || f.seconds < 10 || f.seconds > 600) e.push('Final chase time must be between 10 and 600 seconds.');
  if (!int(f.pointsPerCorrect) || f.pointsPerCorrect < 0 || f.pointsPerCorrect > L.maxPoints) e.push('Final chase points per correct clue is invalid.');
  if (!int(f.passOnTimeout) || f.passOnTimeout < 0 || f.passOnTimeout > f.clues) e.push('Pass mark on timeout cannot exceed the number of final clues.');

  for (const field of CLUE_FIELDS) {
    if (!text(s.clueLabels[field], 40)) e.push(`A label is required for ${field}.`);
  }
  for (const [k, v] of Object.entries(s.clueTemplates)) {
    if (!text(v, 300) || !v.includes('{clue}')) e.push(`The "${k}" clue template must include {clue}.`);
  }

  const keys = new Set<string>();
  for (const a of s.achievements) {
    if (!a || !text(a.key, 40) || !/^[a-z0-9-]+$/.test(a.key)) { e.push('Achievement keys must be lowercase letters, numbers and dashes.'); continue; }
    if (keys.has(a.key)) e.push(`Duplicate achievement key "${a.key}".`);
    keys.add(a.key);
    if (!text(a.name, 40) || !text(a.description, 160)) e.push(`Achievement "${a.key}" needs a name and a description.`);
    const r = a.rule as AchievementRule | undefined;
    const known = r && ['secondsLeftAtLeast', 'secondsLeftAtMost', 'streakAtLeast', 'gameWon'].includes(r.type);
    if (!known) e.push(`Achievement "${a.key}" has an invalid rule.`);
    else if (r.type !== 'gameWon' && (!int((r as { value: number }).value) || (r as { value: number }).value < 0)) {
      e.push(`Achievement "${a.key}" needs a whole-number threshold.`);
    }
  }
  if (s.achievements.length > 20) e.push('At most 20 achievements.');

  if (!/^-?\d+(\.\d+)? -?\d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/.test(s.map.viewBox)) e.push('The map viewBox must be four numbers, e.g. "0 0 744 600".');
  for (const z of ['nw', 'ne', 'nc', 'sw', 'se', 'ss']) {
    if (!text(s.map.zoneNames[z], 40)) e.push(`A display name is required for zone "${z}".`);
  }
  if (!int(s.xpScoreDivisor) || s.xpScoreDivisor < 1) e.push('XP divisor must be 1 or more.');
  if (!int(s.minXp) || s.minXp < 0) e.push('Minimum XP cannot be negative.');
  if (!int(s.mapIntroMs) || s.mapIntroMs < 0 || s.mapIntroMs > 15000) e.push('Map intro time must be 0 to 15000 ms.');
  if (!int(s.revealMs) || s.revealMs < 500 || s.revealMs > 20000) e.push('Reveal time must be 500 to 20000 ms.');
  return e;
}

// ── Game structure ───────────────────────────────────────────────

/** Normal (one-clue) rounds in a game; the last state is the final chase when enabled. */
export function normalRounds(s: Pick<KarmenSettings, 'gameLength' | 'finalChase'>): number {
  return s.finalChase.enabled ? s.gameLength - 1 : s.gameLength;
}

/** An interrogation is offered at the start of round `index` (0-based): every Nth, never the first. */
export function interrogationDue(index: number, every: number, rounds: number): boolean {
  return every > 0 && index > 0 && index % every === 0 && index < rounds;
}

export function fillTemplate(tpl: string, character: string, clue: string): string {
  return tpl.replace(/\{character\}/g, character).replace(/\{clue\}/g, clue);
}

// ── Scoring ──────────────────────────────────────────────────────

export interface CorrectScore {
  points: number;
  streakBonus: boolean;
}

/** Points for a correct answer. `newStreak` already includes this answer. */
export function scoreForCorrect(p: KarmenSettings['points'], secondsLeft: number, newStreak: number): CorrectScore {
  let points = p.correctBase + Math.max(0, secondsLeft) * p.timeBonusPerSecond;
  const streakBonus = newStreak > 0 && newStreak % p.streakEvery === 0;
  if (streakBonus) points += p.streakBonus;
  return { points, streakBonus };
}

export function xpForScore(score: number, divisor: number, minXp: number): number {
  return Math.max(minXp, Math.round(score / divisor));
}

// ── Achievements ─────────────────────────────────────────────────

export interface AchievementContext {
  /** Set after a correct answer in a normal round. */
  answer?: { secondsLeft: number; streak: number };
  won?: boolean;
}

/** Keys newly unlocked by this event (never repeats ones already held). */
export function evaluateAchievements(defs: AchievementDef[], ctx: AchievementContext, held: string[]): string[] {
  const out: string[] = [];
  for (const d of defs) {
    if (held.includes(d.key) || out.includes(d.key)) continue;
    const r = d.rule;
    let hit = false;
    if (r.type === 'gameWon') hit = !!ctx.won;
    else if (ctx.answer) {
      if (r.type === 'secondsLeftAtLeast') hit = ctx.answer.secondsLeft >= r.value;
      else if (r.type === 'secondsLeftAtMost') hit = ctx.answer.secondsLeft <= r.value;
      else if (r.type === 'streakAtLeast') hit = ctx.answer.streak >= r.value;
    }
    if (hit) out.push(d.key);
  }
  return out;
}

// ── Randomness ───────────────────────────────────────────────────

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const b = [...arr];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** A clue type for each of `count` rounds: shuffled passes through all clue types (no long runs of one kind). */
export function planClueFields(count: number, rng: () => number = Math.random): ClueField[] {
  const out: ClueField[] = [];
  while (out.length < count) out.push(...shuffle(CLUE_FIELDS, rng));
  return out.slice(0, count);
}

/**
 * The shuffled option keys for one question: the correct region, then the
 * admin's chosen decoys (plausible neighbours), topped up with random other
 * regions. Decoy names that aren't on the map are ignored.
 */
export function buildChoiceKeys(
  correctKey: string,
  decoyKeys: string[],
  allKeys: string[],
  count: number,
  rng: () => number = Math.random,
): string[] {
  const seen = new Set<string>([correctKey]);
  const wrong: string[] = [];
  for (const k of decoyKeys) {
    if (!seen.has(k) && allKeys.includes(k)) { seen.add(k); wrong.push(k); }
  }
  for (const k of shuffle(allKeys.filter((x) => !seen.has(x)), rng)) {
    if (wrong.length >= count - 1) break;
    seen.add(k);
    wrong.push(k);
  }
  return shuffle([correctKey, ...wrong.slice(0, count - 1)], rng);
}

// ── Timing (server owns the clock) ───────────────────────────────

/** Network grace so a last-second click is not rejected. */
export const KARMEN_TIMEOUT_GRACE_MS = 3000;
/** If the client never reports that the map intro closed, the clock starts this long after the round was issued. */
export const KARMEN_BEGIN_GRACE_MS = 8000;

export function secondsLeft(startedAt: Date, limitSec: number, now: Date = new Date()): number {
  const elapsed = (now.getTime() - startedAt.getTime()) / 1000;
  return Math.min(limitSec, Math.max(0, Math.ceil(limitSec - elapsed)));
}

export function isExpired(startedAt: Date, limitSec: number, now: Date = new Date()): boolean {
  return now.getTime() - startedAt.getTime() > limitSec * 1000 + KARMEN_TIMEOUT_GRACE_MS;
}

/** A client may only report "time's up" once (almost) all the time has really passed. */
export function timeUpIsBelievable(startedAt: Date, limitSec: number, now: Date = new Date()): boolean {
  return now.getTime() - startedAt.getTime() >= (limitSec - 2) * 1000;
}

/** Final chase result: all clues answered -> won only if all correct; clock expired -> won at the pass mark. */
export function finalChaseWon(correct: number, clues: number, answeredAll: boolean, passOnTimeout: number): boolean {
  return answeredAll ? correct === clues : correct >= passOnTimeout;
}

// ── Sanitising admin-authored markup ─────────────────────────────

/**
 * Clue text in the seed data uses <strong>, <em> and <br>. Everything else is
 * escaped, so admin-authored clues can never inject script into a player's page.
 */
export function sanitizeClueHtml(input: string): string {
  const esc = input.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc
    .replace(/&lt;(\/?)(strong|em)&gt;/gi, '<$1$2>')
    .replace(/&lt;br\s*\/?&gt;/gi, '<br>');
}

/** Avatar SVGs are rendered as markup, so refuse anything that could run code. Returns null when unsafe. */
export function sanitizeSvg(input: string | null | undefined): string | null {
  if (!input) return null;
  const svg = input.trim();
  if (!/^<svg[\s>][\s\S]*<\/svg>$/i.test(svg)) return null;
  if (/<\s*(script|foreignObject|iframe|object|embed|link|style)\b/i.test(svg)) return null;
  if (/\son[a-z]+\s*=/i.test(svg)) return null;
  if (/(javascript|data):/i.test(svg) || /xlink:href\s*=\s*["']?\s*https?:/i.test(svg)) return null;
  return svg;
}


// ── clue variants (admin-authored alternative wordings) ────────────────────

export const MAX_CLUE_VARIANTS = 8;
export const MAX_CLUE_LENGTH = 500;

/** Trim and validate an admin-submitted variants object. Empty/blank entries are dropped. */
export function cleanClueVariants(raw: unknown): { value: Partial<Record<ClueField, string[]>>; errors: string[] } {
  const value: Partial<Record<ClueField, string[]>> = {};
  const errors: string[] = [];
  if (raw === undefined || raw === null) return { value, errors };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { value, errors: ['clueVariants must be an object.'] };
  for (const [key, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!(CLUE_FIELDS as string[]).includes(key)) {
      errors.push(`Unknown clue field "${key}".`);
      continue;
    }
    if (!Array.isArray(list)) {
      errors.push(`${key}: variants must be a list.`);
      continue;
    }
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of list) {
      if (typeof item !== 'string') {
        errors.push(`${key}: every variant must be text.`);
        continue;
      }
      const t = item.trim();
      if (!t || seen.has(t.toLowerCase())) continue;
      if (t.length > MAX_CLUE_LENGTH) errors.push(`${key}: a variant is longer than ${MAX_CLUE_LENGTH} characters.`);
      seen.add(t.toLowerCase());
      out.push(t);
    }
    if (out.length > MAX_CLUE_VARIANTS) errors.push(`${key}: at most ${MAX_CLUE_VARIANTS} alternative versions.`);
    if (out.length) value[key as ClueField] = out;
  }
  return { value, errors };
}

/** Small stable string hash (FNV-1a) so a given game+round always shows the same wording. */
export function stableHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The wording to show: the main clue or one of its variants, chosen deterministically from `seed`. */
export function pickClueText(main: string, variants: readonly string[] | undefined, seed: string): string {
  const all = [main, ...(variants ?? [])].filter((t) => typeof t === 'string' && t.trim().length > 0);
  if (!all.length) return main ?? '';
  return all[stableHash(seed) % all.length];
}

/** Put cases the player has not seen in their last few games first; top up from the seen ones. */
export function preferUnseen<T extends { id: string }>(
  cases: T[],
  seenIds: ReadonlySet<string>,
  count: number,
  rng: () => number = Math.random,
): T[] {
  const mix = (l: T[]) => shuffle(l, rng);
  const fresh = mix(cases.filter((c) => !seenIds.has(c.id)));
  const seen = mix(cases.filter((c) => seenIds.has(c.id)));
  return [...fresh, ...seen].slice(0, count);
}
