import { LEGACY_SUBJECT_KEY_MAP, wordConnectSubjectMeta } from '../word-connect-subjects';
import {
  generatePuzzles,
  type WcDifficulty,
  type WcPlacedWord,
} from '../word-connect-layout';
import { WORD_BANKS } from './word-connect-bank';
import { WORD_CONNECT_SEED } from './word-connect-seed-data';

// How many generated puzzles each subject gets per difficulty. Together with
// the hand-made originals this gives every subject ~40 levels, while a game
// only plays `levelsPerGame` of them — so a student needs several runs just
// to *see* everything, and the unseen-first picker keeps it fresh.
export const GENERATED_PER_SUBJECT: Record<WcDifficulty, number> = {
  easy: 12,
  medium: 14,
  hard: 10,
};

export interface BuiltSeedPuzzle {
  seedKey: string;
  subjectKey: string;
  subjectName: string;
  icon: string;
  color: string;
  orderIndex: number;
  difficulty: WcDifficulty;
  words: WcPlacedWord[];
}

const GENERATED_ORDER_START = 100;

/** The 30 original prototype puzzles, moved onto the app's real subjects. */
export function originalSeedPuzzles(): BuiltSeedPuzzle[] {
  return WORD_CONNECT_SEED.map((p) => {
    const subjectKey = LEGACY_SUBJECT_KEY_MAP[p.subjectKey] ?? p.subjectKey;
    const meta = wordConnectSubjectMeta(subjectKey);
    return {
      seedKey: `orig:${subjectKey}:${p.orderIndex}`,
      subjectKey,
      subjectName: meta.name,
      icon: meta.icon,
      color: meta.color,
      orderIndex: p.orderIndex,
      difficulty: 'medium' as WcDifficulty,
      words: p.words,
    };
  });
}

export function generateSeedPuzzles(): BuiltSeedPuzzle[] {
  const out: BuiltSeedPuzzle[] = [];
  for (const [subjectKey, bank] of Object.entries(WORD_BANKS)) {
    const meta = wordConnectSubjectMeta(subjectKey);
    const usage = new Map<string, number>();
    const signatures = new Set<string>();
    let order = GENERATED_ORDER_START;
    // Hard puzzles are the most constrained, so they get first pick of the
    // word pool; numbering still runs easy -> medium -> hard.
    const batches = {} as Record<WcDifficulty, ReturnType<typeof generatePuzzles>>;
    (['hard', 'medium', 'easy'] as WcDifficulty[]).forEach((difficulty) => {
      batches[difficulty] = generatePuzzles(
        bank,
        difficulty,
        GENERATED_PER_SUBJECT[difficulty],
        subjectKey,
        usage,
        signatures,
      );
      // Rare-letter banks can come up short once the common words are used;
      // top up with a fresh usage map (still distinct via `signatures`).
      const missing = GENERATED_PER_SUBJECT[difficulty] - batches[difficulty].length;
      if (missing > 0) {
        batches[difficulty].push(
          ...generatePuzzles(bank, difficulty, missing, `${subjectKey}:topup`, new Map(), signatures),
        );
      }
    });
    (['easy', 'medium', 'hard'] as WcDifficulty[]).forEach((difficulty) => {
      batches[difficulty].forEach((p, i) => {
        out.push({
          seedKey: `gen:${subjectKey}:${difficulty}:${i}`,
          subjectKey,
          subjectName: meta.name,
          icon: meta.icon,
          color: meta.color,
          orderIndex: order++,
          difficulty,
          words: p.words,
        });
      });
    });
  }
  return out;
}

/** Fresh (slow) build of everything — used by the generator script and tests. */
export function buildWordConnectSeed(): BuiltSeedPuzzle[] {
  return [...originalSeedPuzzles(), ...generateSeedPuzzles()];
}
