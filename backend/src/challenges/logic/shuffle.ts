/** FNV-1a: a tiny stable string -> 32-bit seed. */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: a small deterministic PRNG, so the same seed always shuffles the same way. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  const rand = rng(hashSeed(seed));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface ShuffleInput {
  /** ChallengeQuestion id, in the admin's order. */
  id: string;
  /** Original option labels, in the admin's order. */
  optionLabels: string[];
}

export interface AttemptOrder {
  /** ChallengeQuestion ids in the order THIS student sees them. */
  questionOrder: string[];
  /** For each question, the original option labels in the order THIS student sees them. */
  optionOrder: Record<string, string[]>;
}

/**
 * Every student gets their own question order and option order, so a neighbour's screen (or a
 * screenshot in a group chat) does not help. Seeded by challenge + student, so it is stable.
 */
export function buildAttemptOrder(
  questions: readonly ShuffleInput[],
  seed: string,
  opts: { shuffleQuestions: boolean; shuffleOptions: boolean },
): AttemptOrder {
  const ids = questions.map((q) => q.id);
  const questionOrder = opts.shuffleQuestions ? seededShuffle(ids, `${seed}:q`) : ids;
  const optionOrder: Record<string, string[]> = {};
  for (const q of questions) {
    optionOrder[q.id] = opts.shuffleOptions ? seededShuffle(q.optionLabels, `${seed}:o:${q.id}`) : [...q.optionLabels];
  }
  return { questionOrder, optionOrder };
}
