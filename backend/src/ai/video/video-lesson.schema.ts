/**
 * Sabi Video lesson script — the JSON the AI writes and the whiteboard player acts out.
 *
 * Nothing the model returns is trusted: `parseLessonScript` rebuilds the script from scratch, keeping only
 * known fields, clamping every length, rejecting LaTeX that could do more than draw maths, and (for
 * multiple-choice) checking the lesson lands on the question's real correct answer. Anything that fails
 * throws a LessonScriptError whose `reason` is safe to feed back to the model for one corrected retry.
 *
 * The same shape is validated again (zod) in the frontend before playing, so a bad row can never crash a
 * student's player.
 */

export const LESSON_SCHEMA_VERSION = 1;

export type LessonEmphasis = 'normal' | 'note' | 'heading' | 'result';

/**
 * A drawing the whiteboard builds up step by step (a geometric construction, a labelled figure). Coordinates
 * are on a fixed board of 100 wide x 70 high with the origin bottom-left and y pointing UP. Angles are in
 * degrees, measured anticlockwise from the positive x-axis. Plain data only — the player draws it as SVG.
 */
export type DiagramItem =
  | { kind: 'point'; name: string; x: number; y: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; dashed: boolean }
  | { kind: 'arc'; cx: number; cy: number; r: number; from: number; to: number }
  | { kind: 'angle'; x: number; y: number; from: number; to: number; label: string }
  | { kind: 'label'; x: number; y: number; text: string };

export type BoardOp =
  | { type: 'write'; latex: string; emphasis: LessonEmphasis }
  | { type: 'text'; text: string; emphasis: LessonEmphasis }
  /** Adds these drawing items to the diagram on the board (a `clear` step wipes it). */
  | { type: 'diagram'; items: DiagramItem[] }
  | { type: 'clear' };

export interface LessonStep {
  /** Spoken aloud (and shown as the caption). Plain English — never LaTeX. */
  narration: string;
  board: BoardOp;
  /**
   * Server-generated narration audio. Unused until a TTS provider is connected; the player already
   * prefers it over the browser voice when present, so adding TTS later needs no frontend change.
   */
  audioUrl?: string | null;
}

export interface LessonScript {
  version: number;
  title: string;
  /** MCQ: the correct option label ("B"). Written questions: a short final answer, or null. */
  finalAnswer: string | null;
  steps: LessonStep[];
}

export const LIMITS = {
  minSteps: 3,
  maxSteps: 14,
  title: 100,
  narration: 400,
  latex: 300,
  text: 200,
  finalAnswer: 160,
  diagramItemsPerStep: 14,
  diagramItemsTotal: 80,
  diagramName: 12,
  diagramText: 40,
} as const;

export const BOARD_W = 100;
export const BOARD_H = 70;

const EMPHASES: readonly LessonEmphasis[] = [
  'normal',
  'note',
  'heading',
  'result',
];

// KaTeX already refuses these when `trust` is off; stripping them here as well means a stored script is
// safe even if a future renderer is configured differently.
const FORBIDDEN_LATEX =
  /\\(href|url|includegraphics|html[a-zA-Z]*|input|include|write|def|edef|gdef|xdef|let|newcommand|renewcommand|providecommand|catcode|csname|expandafter|immediate|openout|read)(?![a-zA-Z])/;

export class LessonScriptError extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = 'LessonScriptError';
  }
}

export interface ParseOptions {
  /** The question's correct option label, when it is an MCQ — the lesson must land on it. */
  correctLabel?: string | null;
  /** The text of the correct option, accepted as an alternative way of stating the final answer. */
  correctText?: string | null;
}

function fail(reason: string): never {
  throw new LessonScriptError(reason);
}

/** Models wrap JSON in fences or add a sentence around it; take the outermost object. */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    return fail(
      'The reply was not valid JSON. Reply with ONLY the JSON object.',
    );
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

function stripMathDelimiters(latex: string): string {
  return latex
    .trim()
    .replace(/^\$\$?/, '')
    .replace(/\$\$?$/, '')
    .replace(/^\\\[/, '')
    .replace(/\\\]$/, '')
    .replace(/^\\\(/, '')
    .replace(/\\\)$/, '')
    .trim();
}

function emphasisOf(v: unknown): LessonEmphasis {
  return typeof v === 'string' && (EMPHASES as readonly string[]).includes(v)
    ? (v as LessonEmphasis)
    : 'normal';
}

/** "B", "(B)", "B) 4", "Option B" -> "B". Null when there is no leading label. */
export function labelOf(answer: string): string | null {
  const m = answer
    .trim()
    .replace(/^option\s+/i, '')
    .match(/^\(?([A-Za-z0-9]{1,3})(?=$|[\s).:\-–])/);
  return m ? m[1].toUpperCase() : null;
}

const normalise = (s: string) =>
  squash(s)
    .toLowerCase()
    .replace(/[.\s]+$/, '');

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

function inBoard(x: number | null, y: number | null): x is number {
  return x !== null && y !== null && x >= 0 && x <= BOARD_W && y >= 0 && y <= BOARD_H;
}

function parseDiagramItem(raw: unknown, n: number): DiagramItem {
  if (!isRecord(raw)) fail(`Step ${n}: every diagram item must be an object with a "kind".`);
  const where = `Step ${n}: diagram "${String(raw.kind)}"`;
  const bounds = `Keep every coordinate on the board: x from 0 to ${BOARD_W}, y from 0 to ${BOARD_H}. Choose a scale that fits the whole figure.`;
  const text = (v: unknown, max: number, what: string): string => {
    if (typeof v !== 'string' || !squash(v)) fail(`${where} needs a ${what}.`);
    const t = squash(v);
    if (t.includes('\\') || t.length > max) fail(`${where}: ${what} must be plain text of at most ${max} characters (no LaTeX).`);
    return t;
  };
  switch (raw.kind) {
    case 'point': {
      const x = num(raw.x), y = num(raw.y);
      if (!inBoard(x, y)) fail(`${where} is off the board. ${bounds}`);
      return { kind: 'point', name: text(raw.name, LIMITS.diagramName, 'name'), x, y: y as number };
    }
    case 'line': {
      const x1 = num(raw.x1), y1 = num(raw.y1), x2 = num(raw.x2), y2 = num(raw.y2);
      if (!inBoard(x1, y1) || !inBoard(x2, y2)) fail(`${where} is off the board. ${bounds}`);
      return { kind: 'line', x1: x1 as number, y1: y1 as number, x2: x2 as number, y2: y2 as number, dashed: raw.dashed === true };
    }
    case 'arc': {
      const cx = num(raw.cx), cy = num(raw.cy), r = num(raw.r), from = num(raw.from), to = num(raw.to);
      if (!inBoard(cx, cy)) fail(`${where} has its centre off the board. ${bounds}`);
      if (r === null || r <= 0 || r > 150) fail(`${where} needs a radius "r" between 0 and 150 (board units).`);
      if (from === null || to === null) fail(`${where} needs "from" and "to" angles in degrees.`);
      return { kind: 'arc', cx: cx as number, cy: cy as number, r, from, to };
    }
    case 'angle': {
      const x = num(raw.x), y = num(raw.y), from = num(raw.from), to = num(raw.to);
      if (!inBoard(x, y)) fail(`${where} is off the board. ${bounds}`);
      if (from === null || to === null) fail(`${where} needs "from" and "to" angles in degrees.`);
      const label = typeof raw.label === 'string' && squash(raw.label) ? text(raw.label, LIMITS.diagramText, 'label') : '';
      return { kind: 'angle', x: x as number, y: y as number, from, to, label };
    }
    case 'label': {
      const x = num(raw.x), y = num(raw.y);
      if (!inBoard(x, y)) fail(`${where} is off the board. ${bounds}`);
      return { kind: 'label', x, y: y as number, text: text(raw.text, LIMITS.diagramText, 'text') };
    }
    default:
      return fail(`Step ${n}: diagram item kind must be "point", "line", "arc", "angle" or "label".`);
  }
}

/** True when every { has a matching } (ignoring escaped \\{ and \\}) — unbalanced LaTeX renders as red source on the board. */
function bracesBalanced(latex: string): boolean {
  let depth = 0;
  const plain = latex.replace(/\\[{}]/g, '');
  for (const ch of plain) {
    if (ch === '{') depth++;
    else if (ch === '}' && --depth < 0) return false;
  }
  return depth === 0;
}

function parseStep(raw: unknown, index: number): LessonStep {
  const n = index + 1;
  if (!isRecord(raw))
    fail(`Step ${n} must be an object with "narration" and "board".`);

  if (typeof raw.narration !== 'string' || !squash(raw.narration)) {
    fail(`Step ${n} has no narration. Every step needs spoken narration.`);
  }
  const narration = squash(raw.narration.replace(/\$/g, ''));
  if (narration.includes('\\')) {
    fail(
      `Step ${n}: narration is spoken aloud, so it must be plain English with no LaTeX or backslashes (say "x squared", not "x^2").`,
    );
  }
  if (narration.length > LIMITS.narration) {
    fail(
      `Step ${n}: narration is too long (max ${LIMITS.narration} characters). Split it into more steps.`,
    );
  }

  if (!isRecord(raw.board)) fail(`Step ${n} needs a "board" object.`);
  const type = raw.board.type;

  if (type === 'clear') return { narration, board: { type: 'clear' } };

  if (type === 'write') {
    if (typeof raw.board.latex !== 'string')
      fail(`Step ${n}: a "write" board needs a "latex" string.`);
    const latex = stripMathDelimiters(raw.board.latex);
    if (!latex) fail(`Step ${n}: the "latex" line is empty.`);
    if (latex.length > LIMITS.latex)
      fail(
        `Step ${n}: the LaTeX line is too long (max ${LIMITS.latex} characters). Use shorter lines.`,
      );
    if (!bracesBalanced(latex))
      fail(
        `Step ${n}: the LaTeX line has unbalanced curly braces, so it cannot be typeset. Close every { with a }. Draw figures with a "diagram" step, not with ASCII arrows like "--->".`,
      );
    if (FORBIDDEN_LATEX.test(latex))
      fail(
        `Step ${n}: the LaTeX uses a macro that is not allowed. Use only ordinary maths commands.`,
      );
    return {
      narration,
      board: { type: 'write', latex, emphasis: emphasisOf(raw.board.emphasis) },
    };
  }

  if (type === 'text') {
    if (typeof raw.board.text !== 'string' || !squash(raw.board.text))
      fail(`Step ${n}: a "text" board needs a "text" string.`);
    const text = squash(raw.board.text);
    if (text.length > LIMITS.text)
      fail(
        `Step ${n}: board text is too long (max ${LIMITS.text} characters). Keep board lines short.`,
      );
    return {
      narration,
      board: { type: 'text', text, emphasis: emphasisOf(raw.board.emphasis) },
    };
  }

  if (type === 'diagram') {
    if (!Array.isArray(raw.board.items) || raw.board.items.length === 0)
      fail(`Step ${n}: a "diagram" board needs a non-empty "items" array.`);
    if (raw.board.items.length > LIMITS.diagramItemsPerStep)
      fail(`Step ${n}: at most ${LIMITS.diagramItemsPerStep} diagram items per step — draw one construction move per step.`);
    return { narration, board: { type: 'diagram', items: raw.board.items.map((it: unknown) => parseDiagramItem(it, n)) } };
  }

  return fail(`Step ${n}: board.type must be "write", "text", "diagram" or "clear".`);
}

export function parseLessonScript(
  rawText: string,
  opts: ParseOptions = {},
): LessonScript {
  const raw = extractJson(rawText);
  if (!isRecord(raw))
    fail(
      'The reply must be a JSON object with "title", "finalAnswer" and "steps".',
    );
  if (!Array.isArray(raw.steps)) fail('The JSON must contain a "steps" array.');
  if (raw.steps.length < LIMITS.minSteps)
    fail(`Use at least ${LIMITS.minSteps} steps.`);
  if (raw.steps.length > LIMITS.maxSteps)
    fail(`Use at most ${LIMITS.maxSteps} steps — be more concise.`);

  const steps = raw.steps.map(parseStep);
  const drawn = steps.reduce((sum, s) => sum + (s.board.type === 'diagram' ? s.board.items.length : 0), 0);
  if (drawn > LIMITS.diagramItemsTotal)
    fail(`Too many diagram items (max ${LIMITS.diagramItemsTotal} in total). Draw only what the lesson needs.`);
  if (steps[0].board.type === 'clear')
    fail('The first step must put something on the board, not clear it.');
  if (steps[steps.length - 1].board.type === 'clear')
    fail(
      'The last step must show the final answer on the board, not clear it.',
    );

  const title =
    typeof raw.title === 'string' && squash(raw.title)
      ? squash(raw.title).slice(0, LIMITS.title)
      : 'Sabi video lesson';

  const finalAnswer =
    typeof raw.finalAnswer === 'string' && squash(raw.finalAnswer)
      ? squash(raw.finalAnswer).slice(0, LIMITS.finalAnswer)
      : null;

  // The lesson must reach the answer Gravitest already holds for this question. This is the main guard
  // against a fluent, confident, WRONG video being cached and shown to every later student.
  if (opts.correctLabel) {
    const expected = opts.correctLabel.trim().toUpperCase();
    const gotLabel = finalAnswer ? labelOf(finalAnswer) : null;
    const matchesText = !!(
      finalAnswer &&
      opts.correctText &&
      normalise(finalAnswer) === normalise(opts.correctText)
    );
    if (gotLabel !== expected && !matchesText) {
      fail(
        `"finalAnswer" must be the correct option label "${expected}" — your lesson reached a different answer. Re-solve toward "${expected}".`,
      );
    }
  }

  return { version: LESSON_SCHEMA_VERSION, title, finalAnswer, steps };
}
