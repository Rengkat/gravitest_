import { Subject } from 'src/common/enums/enums';
import { WORD_BANKS } from './seed/word-connect-bank';
import { WORD_CONNECT_GENERATED } from './seed/word-connect-generated';
import { originalSeedPuzzles, GENERATED_PER_SUBJECT } from './seed/word-connect-seed-builder';
import {
  autoLayout,
  generatePuzzles,
  toLetterGrid,
  validatePuzzleWords,
  WcPlacedWord,
} from './word-connect-layout';
import { isAppSubject, LEGACY_SUBJECT_KEY_MAP, wordConnectSubjectMeta } from './word-connect-subjects';
import { sanitizeWordConnectSettings, WORD_CONNECT_DEFAULTS } from './game-settings.service';
import { difficultyQuota } from './word-connect.service';

const place = (word: string, dir: 'h' | 'v', row: number, col: number, clue = 'a clue'): WcPlacedWord => ({
  word, dir, row, col, clue,
});

describe('validatePuzzleWords', () => {
  it('accepts a connected puzzle', () => {
    const r = validatePuzzleWords([place('CAT', 'h', 0, 0), place('TEN', 'v', 0, 2)]);
    expect(r.errors).toEqual([]);
    expect(r.rows).toBe(3);
    expect(r.cols).toBe(3);
  });

  it('rejects letter mismatches at a crossing', () => {
    const r = validatePuzzleWords([place('CAT', 'h', 0, 0), place('DOG', 'v', 0, 2)]);
    expect(r.errors.join(' ')).toMatch(/clashes/);
  });

  it('rejects disconnected words', () => {
    const r = validatePuzzleWords([place('CAT', 'h', 0, 0), place('DOG', 'h', 4, 0)]);
    expect(r.errors.join(' ')).toMatch(/don't connect/);
  });

  it('rejects clues that give away the answer', () => {
    const r = validatePuzzleWords([place('CAT', 'h', 0, 0, 'a cat is a pet'), place('TEN', 'v', 0, 2)]);
    expect(r.errors.join(' ')).toMatch(/gives away/);
  });

  it('rejects duplicates, bad letters and oversize grids', () => {
    expect(validatePuzzleWords([place('CAT', 'h', 0, 0), place('CAT', 'v', 0, 0)]).errors.join(' ')).toMatch(/more than once/);
    expect(validatePuzzleWords([place('C4T', 'h', 0, 0), place('TEN', 'v', 0, 2)]).errors.join(' ')).toMatch(/A–Z/);
    expect(validatePuzzleWords([place('CAT', 'h', 0, 0), place('TEN', 'v', 0, 2), place('NINETEEN', 'h', 11, 0)]).errors.length).toBeGreaterThan(0);
  });
});

describe('autoLayout', () => {
  it('places every word of a friendly set in a valid grid', () => {
    const res = autoLayout([
      { word: 'ALGEBRA', clue: 'letters stand for numbers' },
      { word: 'ANGLE', clue: 'space between two lines' },
      { word: 'RADIUS', clue: 'centre to edge' },
      { word: 'SCALE', clue: 'ratio on a map' },
    ]);
    expect(res.unplaced).toEqual([]);
    expect(validatePuzzleWords(res.words).errors).toEqual([]);
  });
});

describe('generator', () => {
  it('is deterministic for the same seed', () => {
    const a = generatePuzzles(WORD_BANKS.physics, 'easy', 3, 'seed-x');
    const b = generatePuzzles(WORD_BANKS.physics, 'easy', 3, 'seed-x');
    expect(a).toEqual(b);
  });
});

describe('shipped content', () => {
  const originals = originalSeedPuzzles();

  it('every bank word is A–Z with a clue that does not contain it', () => {
    for (const [subject, bank] of Object.entries(WORD_BANKS)) {
      const seen = new Set<string>();
      for (const { word, clue } of bank) {
        expect({ subject, word, ok: /^[A-Z]{3,12}$/.test(word) }).toEqual({ subject, word, ok: true });
        expect({ subject, word, leaks: clue.toUpperCase().includes(word) }).toEqual({ subject, word, leaks: false });
        expect({ subject, word, dup: seen.has(word) }).toEqual({ subject, word, dup: false });
        seen.add(word);
      }
    }
  });

  it('only uses real app subjects', () => {
    Object.keys(WORD_BANKS).forEach((k) => expect(isAppSubject(k)).toBe(true));
    Object.values(LEGACY_SUBJECT_KEY_MAP).forEach((k) => expect(Object.values(Subject)).toContain(k));
    expect(wordConnectSubjectMeta('physics').name).toBe('Physics');
  });

  it('every original and generated puzzle is valid', () => {
    originals.forEach((p) => expect({ k: p.seedKey, e: validatePuzzleWords(p.words).errors }).toEqual({ k: p.seedKey, e: [] }));
    WORD_CONNECT_GENERATED.forEach(([k, , , , words]) => {
      const placed = words.map(([word, dir, row, col, clue]) => ({ word, dir, row, col, clue }));
      const r = validatePuzzleWords(placed);
      expect({ k, e: r.errors, w: r.warnings }).toEqual({ k, e: [], w: [] });
      expect(toLetterGrid(placed).length).toBeLessThanOrEqual(10);
    });
  });

  it('generated words and clues come straight from the banks', () => {
    WORD_CONNECT_GENERATED.forEach(([k, subject, , , words]) => {
      const bank = new Map(WORD_BANKS[subject].map((e) => [e.word, e.clue]));
      words.forEach(([word, , , , clue]) => expect({ k, word, clue: bank.get(word) }).toEqual({ k, word, clue }));
    });
  });

  it('gives each subject a deep, tiered puzzle set', () => {
    const total = Object.values(GENERATED_PER_SUBJECT).reduce((a, b) => a + b, 0);
    for (const subject of Object.keys(WORD_BANKS)) {
      const rows = WORD_CONNECT_GENERATED.filter((r) => r[1] === subject);
      expect(rows.length).toBe(total);
      (['easy', 'medium', 'hard'] as const).forEach((d) =>
        expect(rows.filter((r) => r[2] === d).length).toBe(GENERATED_PER_SUBJECT[d]),
      );
    }
    expect(Object.keys(WORD_BANKS).length).toBeGreaterThanOrEqual(18);
  });

  it('seed keys are unique', () => {
    const keys = [...originals.map((o) => o.seedKey), ...WORD_CONNECT_GENERATED.map((r) => r[0])];
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('settings + level mix', () => {
  it('clamps out-of-range values and keeps defaults for junk', () => {
    const s = sanitizeWordConnectSettings({ livesPerLevel: 99, baseReward: -5, levelsPerGame: 'x', status: 'nope' });
    expect(s.livesPerLevel).toBe(5);
    expect(s.baseReward).toBe(0);
    expect(s.levelsPerGame).toBe(WORD_CONNECT_DEFAULTS.levelsPerGame);
    expect(s.status).toBe('active');
  });

  it('splits levels easy → hard and always sums to the total', () => {
    for (let n = 1; n <= 30; n++) {
      const q = difficultyQuota(n);
      expect(q.easy + q.medium + q.hard).toBe(n);
    }
    expect(difficultyQuota(8)).toEqual({ easy: 3, medium: 3, hard: 2 });
  });
});
