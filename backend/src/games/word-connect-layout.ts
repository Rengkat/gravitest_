// ─────────────────────────────────────────────────────────────────────────
// Word Connect layout engine
//
// Pure functions only (no Nest / DB imports) so they can be unit-tested and
// shared by:
//   • the admin API  — validating hand-placed puzzles and auto-arranging a
//                      list of words + clues into an interlocking grid
//   • the seeder     — turning per-subject word banks into hundreds of
//                      distinct puzzles, deterministically
//
// A puzzle is a set of words placed on a fixed grid. Words cross on shared
// letters (a horizontal and a vertical word sharing one cell), which is what
// makes solving one word reveal a letter of the next.
// ─────────────────────────────────────────────────────────────────────────

export type WcDir = 'h' | 'v';
export type WcDifficulty = 'easy' | 'medium' | 'hard';

export interface WcPlacedWord {
  word: string;
  dir: WcDir;
  row: number;
  col: number;
  clue: string;
}

export interface WcWordClue {
  word: string;
  clue: string;
}

export const WC_LIMITS = {
  minWords: 2,
  maxWords: 8,
  minWordLength: 3,
  maxWordLength: 12,
  maxGrid: 10, // rows or cols
  maxClueLength: 220,
} as const;

export interface WcValidationResult {
  errors: string[];
  warnings: string[];
  rows: number;
  cols: number;
}

const WORD_RE = /^[A-Z]+$/;

export function normalizeWord(raw: string): string {
  return (raw ?? '').trim().toUpperCase();
}

function wordCells(w: WcPlacedWord): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < w.word.length; i++) {
    out.push(w.dir === 'h' ? [w.row, w.col + i] : [w.row + i, w.col]);
  }
  return out;
}

const key = (r: number, c: number) => `${r},${c}`;

/**
 * Validates a puzzle. `errors` must be empty for a puzzle to be saved or
 * served; `warnings` are things that still play fine (e.g. two words lying
 * side-by-side without crossing, which the original hand-made puzzles do).
 */
export function validatePuzzleWords(words: WcPlacedWord[]): WcValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Array.isArray(words) || words.length < WC_LIMITS.minWords) {
    errors.push(`A puzzle needs at least ${WC_LIMITS.minWords} words.`);
    return { errors, warnings, rows: 0, cols: 0 };
  }
  if (words.length > WC_LIMITS.maxWords) {
    errors.push(`A puzzle can have at most ${WC_LIMITS.maxWords} words.`);
  }

  const seen = new Set<string>();
  words.forEach((w, i) => {
    const label = `Word ${i + 1}${w.word ? ` (${w.word})` : ''}`;
    if (!WORD_RE.test(w.word ?? '')) {
      errors.push(`${label}: use letters A–Z only (no spaces, digits or hyphens).`);
    } else if (
      w.word.length < WC_LIMITS.minWordLength ||
      w.word.length > WC_LIMITS.maxWordLength
    ) {
      errors.push(
        `${label}: must be ${WC_LIMITS.minWordLength}–${WC_LIMITS.maxWordLength} letters long.`,
      );
    }
    if (seen.has(w.word)) errors.push(`${label}: appears more than once in this puzzle.`);
    seen.add(w.word);

    if (w.dir !== 'h' && w.dir !== 'v') errors.push(`${label}: direction must be h or v.`);
    if (!Number.isInteger(w.row) || !Number.isInteger(w.col) || w.row < 0 || w.col < 0) {
      errors.push(`${label}: row and column must be whole numbers ≥ 0.`);
    }

    const clue = (w.clue ?? '').trim();
    if (!clue) errors.push(`${label}: needs a clue.`);
    else if (clue.length > WC_LIMITS.maxClueLength) {
      errors.push(`${label}: clue is longer than ${WC_LIMITS.maxClueLength} characters.`);
    } else if (w.word && clue.toUpperCase().includes(w.word)) {
      errors.push(`${label}: the clue gives away the answer.`);
    }
  });
  if (errors.length) return { errors, warnings, rows: 0, cols: 0 };

  // Geometry
  const cells = new Map<string, { letter: string; h: number; v: number }>();
  let rows = 0;
  let cols = 0;

  words.forEach((w, idx) => {
    wordCells(w).forEach(([r, c], i) => {
      rows = Math.max(rows, r + 1);
      cols = Math.max(cols, c + 1);
      const k = key(r, c);
      const cell = cells.get(k) ?? { letter: w.word[i], h: -1, v: -1 };
      if (cell.letter !== w.word[i]) {
        errors.push(
          `${w.word} clashes with another word at row ${r + 1}, column ${c + 1} ` +
            `(${cell.letter} vs ${w.word[i]}).`,
        );
      }
      if (cell[w.dir] !== -1) {
        errors.push(`${w.word} overlaps another ${w.dir === 'h' ? 'horizontal' : 'vertical'} word.`);
      }
      cell[w.dir] = idx;
      cells.set(k, cell);
    });
  });
  if (rows > WC_LIMITS.maxGrid || cols > WC_LIMITS.maxGrid) {
    errors.push(
      `The grid is ${rows}×${cols}; the maximum is ${WC_LIMITS.maxGrid}×${WC_LIMITS.maxGrid}.`,
    );
  }
  if (errors.length) return { errors, warnings, rows, cols };

  // Connectivity — every word must be linked to the rest through shared cells.
  const adj: number[][] = words.map(() => []);
  cells.forEach((cell) => {
    if (cell.h !== -1 && cell.v !== -1) {
      adj[cell.h].push(cell.v);
      adj[cell.v].push(cell.h);
    }
  });
  const visited = new Set<number>([0]);
  const stack = [0];
  while (stack.length) {
    const n = stack.pop() as number;
    adj[n].forEach((m) => {
      if (!visited.has(m)) {
        visited.add(m);
        stack.push(m);
      }
    });
  }
  if (visited.size !== words.length) {
    const lonely = words.filter((_, i) => !visited.has(i)).map((w) => w.word);
    errors.push(`These words don't connect to the rest of the puzzle: ${lonely.join(', ')}.`);
  }

  // Touching (non-crossing) neighbours — playable, but confusing on a board.
  let touching = 0;
  cells.forEach((cell, k) => {
    const [r, c] = k.split(',').map(Number);
    const right = cells.get(key(r, c + 1));
    if (right && !(cell.h !== -1 && cell.h === right.h)) touching++;
    const down = cells.get(key(r + 1, c));
    if (down && !(cell.v !== -1 && cell.v === down.v)) touching++;
  });
  if (touching > 0) {
    warnings.push(`${touching} pair(s) of tiles sit side-by-side without belonging to the same word.`);
  }

  return { errors, warnings, rows, cols };
}

/** Letter grid for previews / tests — '' for empty cells. */
export function toLetterGrid(words: WcPlacedWord[]): string[][] {
  let rows = 0;
  let cols = 0;
  words.forEach((w) =>
    wordCells(w).forEach(([r, c]) => {
      rows = Math.max(rows, r + 1);
      cols = Math.max(cols, c + 1);
    }),
  );
  const g = Array.from({ length: rows }, () => Array<string>(cols).fill(''));
  words.forEach((w) => wordCells(w).forEach(([r, c], i) => (g[r][c] = w.word[i])));
  return g;
}

// ─────────────────────────────────────────────────────────────────────────
// Deterministic RNG
// ─────────────────────────────────────────────────────────────────────────

export function hashSeed(input: string): number {
  let h = 1779033703 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ─────────────────────────────────────────────────────────────────────────
// Placement engine (strict crossword rules: crossings only, no side contact)
// ─────────────────────────────────────────────────────────────────────────

interface Occ {
  letter: string;
  h: boolean;
  v: boolean;
}

interface Layout {
  words: WcPlacedWord[];
  occ: Map<string, Occ>;
  minR: number;
  maxR: number;
  minC: number;
  maxC: number;
}

function emptyLayout(): Layout {
  return {
    words: [],
    occ: new Map(),
    minR: Infinity,
    maxR: -Infinity,
    minC: Infinity,
    maxC: -Infinity,
  };
}

interface Candidate {
  dir: WcDir;
  row: number;
  col: number;
  crossings: number;
  rows: number;
  cols: number;
}

function evaluate(
  layout: Layout,
  word: string,
  dir: WcDir,
  row: number,
  col: number,
  maxGrid: number,
): Candidate | null {
  const dr = dir === 'v' ? 1 : 0;
  const dc = dir === 'h' ? 1 : 0;

  // cells just before / after the word along its direction must be free
  if (layout.occ.has(key(row - dr, col - dc))) return null;
  if (layout.occ.has(key(row + dr * word.length, col + dc * word.length))) return null;

  let crossings = 0;
  for (let i = 0; i < word.length; i++) {
    const r = row + dr * i;
    const c = col + dc * i;
    const cell = layout.occ.get(key(r, c));
    if (cell) {
      if (cell.letter !== word[i]) return null;
      if (cell[dir]) return null; // would run along an existing word
      crossings++;
    } else {
      // brand-new tile — its two side neighbours must be empty
      const aKey = dir === 'h' ? key(r - 1, c) : key(r, c - 1);
      const bKey = dir === 'h' ? key(r + 1, c) : key(r, c + 1);
      if (layout.occ.has(aKey) || layout.occ.has(bKey)) return null;
    }
  }
  if (crossings === 0 && layout.words.length > 0) return null;

  const endR = row + dr * (word.length - 1);
  const endC = col + dc * (word.length - 1);
  const minR = Math.min(layout.minR, row);
  const maxR = Math.max(layout.maxR, endR);
  const minC = Math.min(layout.minC, col);
  const maxC = Math.max(layout.maxC, endC);
  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  if (rows > maxGrid || cols > maxGrid) return null;

  return { dir, row, col, crossings, rows, cols };
}

function commit(layout: Layout, w: WcPlacedWord): void {
  wordCells(w).forEach(([r, c], i) => {
    const k = key(r, c);
    const cell = layout.occ.get(k) ?? { letter: w.word[i], h: false, v: false };
    cell[w.dir] = true;
    layout.occ.set(k, cell);
    layout.minR = Math.min(layout.minR, r);
    layout.maxR = Math.max(layout.maxR, r);
    layout.minC = Math.min(layout.minC, c);
    layout.maxC = Math.max(layout.maxC, c);
  });
  layout.words.push(w);
}

function candidatesFor(layout: Layout, word: string, maxGrid: number): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const p of layout.words) {
    for (let i = 0; i < p.word.length; i++) {
      for (let j = 0; j < word.length; j++) {
        if (p.word[i] !== word[j]) continue;
        const dir: WcDir = p.dir === 'h' ? 'v' : 'h';
        const row = p.dir === 'h' ? p.row - j : p.row + i;
        const col = p.dir === 'h' ? p.col + i : p.col - j;
        const k = `${dir}:${row}:${col}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const cand = evaluate(layout, word, dir, row, col, maxGrid);
        if (cand) out.push(cand);
      }
    }
  }
  return out;
}

function scoreCandidate(c: Candidate, rng: () => number): number {
  // reward crossings, prefer compact boards, small random jitter for variety
  return c.crossings * 3 - c.rows * c.cols * 0.12 + rng() * 1.5;
}

function normalize(layout: Layout): WcPlacedWord[] {
  const minR = Math.min(...layout.words.map((w) => w.row));
  const minC = Math.min(...layout.words.map((w) => w.col));
  return layout.words.map((w) => ({ ...w, row: w.row - minR, col: w.col - minC }));
}

// ─────────────────────────────────────────────────────────────────────────
// Difficulty profiles + generator
// ─────────────────────────────────────────────────────────────────────────

export interface DifficultyProfile {
  difficulty: WcDifficulty;
  minWords: number;
  maxWords: number;
  minLen: number;
  maxLen: number;
  seedMinLen: number;
  maxGrid: number;
}

export const DIFFICULTY_PROFILES: Record<WcDifficulty, DifficultyProfile> = {
  easy: { difficulty: 'easy', minWords: 3, maxWords: 4, minLen: 3, maxLen: 7, seedMinLen: 4, maxGrid: 7 },
  medium: { difficulty: 'medium', minWords: 4, maxWords: 5, minLen: 4, maxLen: 8, seedMinLen: 6, maxGrid: 8 },
  hard: { difficulty: 'hard', minWords: 5, maxWords: 6, minLen: 4, maxLen: 11, seedMinLen: 6, maxGrid: 10 },
};

export interface GeneratedPuzzle {
  difficulty: WcDifficulty;
  words: WcPlacedWord[];
}

function buildOne(
  pool: WcWordClue[],
  profile: DifficultyProfile,
  rng: () => number,
  usage: Map<string, number>,
): WcPlacedWord[] | null {
  const eligible = pool.filter(
    (w) => w.word.length >= profile.minLen && w.word.length <= profile.maxLen,
  );
  const seeds = eligible.filter((w) => w.word.length >= profile.seedMinLen);
  if (!seeds.length || eligible.length < profile.minWords) return null;

  const byUsage = (list: WcWordClue[]) =>
    shuffled(list, rng).sort((a, b) => (usage.get(a.word) ?? 0) - (usage.get(b.word) ?? 0));

  const target = profile.minWords + Math.floor(rng() * (profile.maxWords - profile.minWords + 1));
  const layout = emptyLayout();

  // seed word: among the least-used long words
  const seedPick = byUsage(seeds).slice(0, 6);
  const seed = seedPick[Math.floor(rng() * seedPick.length)];
  commit(layout, { word: seed.word, clue: seed.clue, dir: 'h', row: 0, col: 0 });

  while (layout.words.length < target) {
    const used = new Set(layout.words.map((w) => w.word));
    const pending = byUsage(eligible.filter((w) => !used.has(w.word))).slice(0, 18);
    let best: { cand: Candidate; wc: WcWordClue; score: number } | null = null;
    for (const wc of pending) {
      const cands = candidatesFor(layout, wc.word, profile.maxGrid);
      for (const cand of cands) {
        const score = scoreCandidate(cand, rng) - (usage.get(wc.word) ?? 0) * 0.8;
        if (!best || score > best.score) best = { cand, wc, score };
      }
    }
    if (!best) break;
    commit(layout, {
      word: best.wc.word,
      clue: best.wc.clue,
      dir: best.cand.dir,
      row: best.cand.row,
      col: best.cand.col,
    });
  }

  if (layout.words.length < profile.minWords) return null;
  const words = normalize(layout);
  const check = validatePuzzleWords(words);
  if (check.errors.length || check.warnings.length) return null; // strict: no touching tiles
  return words;
}

/**
 * Generates `count` distinct puzzles of one difficulty from a word bank.
 * Deterministic for a given (bank, difficulty, count, seed). `usage` is shared
 * across calls so a subject's words are spread evenly over its whole puzzle set.
 */
export function generatePuzzles(
  bank: WcWordClue[],
  difficulty: WcDifficulty,
  count: number,
  seed: string,
  usage: Map<string, number> = new Map(),
  avoidSignatures: Set<string> = new Set(),
): GeneratedPuzzle[] {
  const profile = DIFFICULTY_PROFILES[difficulty];
  const rng = mulberry32(hashSeed(`${seed}:${difficulty}`));
  const out: GeneratedPuzzle[] = [];
  let guard = 0;

  while (out.length < count && guard < count * 400) {
    guard++;
    const words = buildOne(bank, profile, rng, usage);
    if (!words) continue;
    const sig = words
      .map((w) => w.word)
      .sort()
      .join('|');
    if (avoidSignatures.has(sig)) continue;
    avoidSignatures.add(sig);
    words.forEach((w) => usage.set(w.word, (usage.get(w.word) ?? 0) + 1));
    out.push({ difficulty, words });
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────
// Admin auto-layout: arrange *these* words into one connected grid
// ─────────────────────────────────────────────────────────────────────────

export interface AutoLayoutResult {
  words: WcPlacedWord[];
  unplaced: string[];
  rows: number;
  cols: number;
}

export function autoLayout(
  input: WcWordClue[],
  opts: { attempts?: number; seed?: string; maxGrid?: number } = {},
): AutoLayoutResult {
  const attempts = opts.attempts ?? 250;
  const maxGrid = opts.maxGrid ?? WC_LIMITS.maxGrid;
  const rng = mulberry32(hashSeed(opts.seed ?? input.map((w) => w.word).join('|')));

  let best: AutoLayoutResult | null = null;

  for (let a = 0; a < attempts; a++) {
    // longest words first (they have the most crossing options), lightly shuffled
    const order = shuffled(input, rng).sort(
      (x, y) => y.word.length - x.word.length + (rng() - 0.5) * 2,
    );
    const layout = emptyLayout();
    const unplaced: string[] = [];

    commit(layout, { ...order[0], dir: rng() < 0.5 ? 'h' : 'v', row: 0, col: 0 });
    for (let i = 1; i < order.length; i++) {
      const wc = order[i];
      const cands = candidatesFor(layout, wc.word, maxGrid);
      if (!cands.length) {
        unplaced.push(wc.word);
        continue;
      }
      let pick = cands[0];
      let pickScore = -Infinity;
      for (const c of cands) {
        const s = scoreCandidate(c, rng);
        if (s > pickScore) {
          pick = c;
          pickScore = s;
        }
      }
      commit(layout, { ...wc, dir: pick.dir, row: pick.row, col: pick.col });
    }

    const words = normalize(layout);
    const rows = Math.max(...words.map((w) => (w.dir === 'v' ? w.row + w.word.length : w.row + 1)));
    const cols = Math.max(...words.map((w) => (w.dir === 'h' ? w.col + w.word.length : w.col + 1)));
    const res: AutoLayoutResult = { words, unplaced, rows, cols };

    const better =
      !best ||
      res.unplaced.length < best.unplaced.length ||
      (res.unplaced.length === best.unplaced.length && res.rows * res.cols < best.rows * best.cols);
    if (better) best = res;
    if (best && best.unplaced.length === 0 && a > 40) break; // good enough
  }

  return best as AutoLayoutResult;
}
