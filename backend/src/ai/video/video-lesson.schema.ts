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

export type BoardOp =
  | { type: 'write'; latex: string; emphasis: LessonEmphasis }
  | { type: 'text'; text: string; emphasis: LessonEmphasis }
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
} as const;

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

  return fail(`Step ${n}: board.type must be "write", "text" or "clear".`);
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
