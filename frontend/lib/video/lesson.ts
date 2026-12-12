/**
 * Sabi Video lesson — the shape the server sends and the whiteboard acts out. Mirrors the backend's
 * LessonScript (backend/src/ai/video/video-lesson.schema.ts). The server already validates; this is the
 * client's own check so that a stale or hand-edited row can never crash a student's player.
 */

export type Emphasis = "normal" | "note" | "heading" | "result";

/**
 * One drawn element of a figure. The board is 100 wide x 70 high, origin bottom-left, y UP; angles are degrees
 * measured anticlockwise from the positive x-axis. Mirrors DiagramItem in the backend schema.
 */
export type DiagramItem =
  | { kind: "point"; name: string; x: number; y: number }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; dashed: boolean }
  | { kind: "arc"; cx: number; cy: number; r: number; from: number; to: number }
  | { kind: "angle"; x: number; y: number; from: number; to: number; label: string }
  | { kind: "label"; x: number; y: number; text: string };

export const BOARD_W = 100;
export const BOARD_H = 70;

export type BoardOp =
  | { type: "write"; latex: string; emphasis: Emphasis }
  | { type: "text"; text: string; emphasis: Emphasis }
  | { type: "diagram"; items: DiagramItem[] }
  | { type: "clear" };

export interface LessonStep {
  /** Spoken aloud and shown as the caption. */
  narration: string;
  board: BoardOp;
  /** Server-generated narration audio, when a TTS provider is connected. Preferred over the browser voice. */
  audioUrl?: string | null;
}

export interface Lesson {
  version: number;
  title: string;
  finalAnswer: string | null;
  steps: LessonStep[];
}

/**
 * A line currently on the board. `id` is the index of the step that wrote it (stable across renders).
 * All diagram steps since the last `clear` share ONE drawing: `id` is the step that started it, `lastId` the step
 * that added most recently, and items from `newFrom` on are the ones that step added (the only ones animated).
 */
export type BoardLine =
  | ({ id: number } & Exclude<BoardOp, { type: "clear" } | { type: "diagram" }>)
  | { id: number; type: "diagram"; items: DiagramItem[]; lastId: number; newFrom: number };

const EMPHASES: readonly string[] = ["normal", "note", "heading", "result"];
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const onBoard = (x: unknown, y: unknown) => finite(x) && finite(y) && x >= 0 && x <= BOARD_W && y >= 0 && y <= BOARD_H;

/** Rebuilds the drawing items from untrusted data; null when any item is malformed (the whole lesson is then refused). */
export function parseDiagramItems(raw: unknown): DiagramItem[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 80) return null;
  const items: DiagramItem[] = [];
  for (const it of raw) {
    if (!isRecord(it)) return null;
    if (it.kind === "point" && str(it.name) && onBoard(it.x, it.y)) items.push({ kind: "point", name: it.name.slice(0, 12), x: it.x as number, y: it.y as number });
    else if (it.kind === "line" && onBoard(it.x1, it.y1) && onBoard(it.x2, it.y2))
      items.push({ kind: "line", x1: it.x1 as number, y1: it.y1 as number, x2: it.x2 as number, y2: it.y2 as number, dashed: it.dashed === true });
    else if (it.kind === "arc" && onBoard(it.cx, it.cy) && finite(it.r) && it.r > 0 && it.r <= 150 && finite(it.from) && finite(it.to))
      items.push({ kind: "arc", cx: it.cx as number, cy: it.cy as number, r: it.r, from: it.from, to: it.to });
    else if (it.kind === "angle" && onBoard(it.x, it.y) && finite(it.from) && finite(it.to))
      items.push({ kind: "angle", x: it.x as number, y: it.y as number, from: it.from, to: it.to, label: typeof it.label === "string" ? it.label.slice(0, 40) : "" });
    else if (it.kind === "label" && str(it.text) && onBoard(it.x, it.y)) items.push({ kind: "label", x: it.x as number, y: it.y as number, text: it.text.slice(0, 40) });
    else return null;
  }
  return items;
}

function parseStep(raw: unknown): LessonStep | null {
  if (!isRecord(raw) || !str(raw.narration) || !isRecord(raw.board)) return null;
  const b = raw.board;
  const emphasis = (typeof b.emphasis === "string" && EMPHASES.includes(b.emphasis) ? b.emphasis : "normal") as Emphasis;
  const audioUrl = typeof raw.audioUrl === "string" && /^https?:\/\//i.test(raw.audioUrl) ? raw.audioUrl : null;

  let board: BoardOp;
  if (b.type === "clear") board = { type: "clear" };
  else if (b.type === "write" && str(b.latex)) board = { type: "write", latex: b.latex, emphasis };
  else if (b.type === "text" && str(b.text)) board = { type: "text", text: b.text, emphasis };
  else if (b.type === "diagram") {
    const items = parseDiagramItems(b.items);
    if (!items) return null;
    board = { type: "diagram", items };
  } else return null;

  return { narration: raw.narration.trim(), board, audioUrl };
}

/** Returns a playable lesson, or null when the data is not one (never throws). */
export function parseLesson(raw: unknown): Lesson | null {
  if (!isRecord(raw) || !Array.isArray(raw.steps) || raw.steps.length === 0) return null;
  const steps: LessonStep[] = [];
  for (const s of raw.steps) {
    const step = parseStep(s);
    if (!step) return null; // a half-valid lesson would teach the wrong thing — refuse it whole
    steps.push(step);
  }
  return {
    version: typeof raw.version === "number" ? raw.version : 1,
    title: str(raw.title) ? raw.title.trim() : "Sabi video lesson",
    finalAnswer: str(raw.finalAnswer) ? raw.finalAnswer.trim() : null,
    steps,
  };
}

/** What is on the board once step `index` has been written: a `clear` step wipes everything before it. */
export function boardAt(steps: LessonStep[], index: number): BoardLine[] {
  const lines: BoardLine[] = [];
  const end = Math.min(index, steps.length - 1);
  for (let i = 0; i <= end; i++) {
    const op = steps[i].board;
    if (op.type === "clear") lines.length = 0;
    else if (op.type === "diagram") {
      const existing = lines.find((l): l is Extract<BoardLine, { type: "diagram" }> => l.type === "diagram");
      if (existing) {
        existing.newFrom = existing.items.length;
        existing.items = [...existing.items, ...op.items];
        existing.lastId = i;
      } else lines.push({ id: i, type: "diagram", items: op.items, lastId: i, newFrom: 0 });
    } else lines.push({ id: i, ...op });
  }
  return lines;
}

/* ─── Timing ──────────────────────────────────────────────────────────── */

const MS_PER_WORD = 380; // ~158 wpm, a calm teaching pace
const MIN_STEP_MS = 1800;

/** How long a step takes when nothing is speaking it (captions-only / muted / speech unsupported). */
export function estimateNarrationMs(text: string, rate = 1): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(MIN_STEP_MS, words * MS_PER_WORD) / clampRate(rate);
}

export function clampRate(rate: number): number {
  return Math.min(2, Math.max(0.5, Number.isFinite(rate) ? rate : 1));
}

export function estimateLessonMs(steps: LessonStep[], rate = 1): number {
  return steps.reduce((sum, s) => sum + estimateNarrationMs(s.narration, rate) + GAP_MS / clampRate(rate), 0);
}

/** Pause between one step finishing and the next starting. */
export const GAP_MS = 450;

/** 95000 -> "1:35" */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/* ─── Voice choice ────────────────────────────────────────────────────── */

export interface VoiceLike {
  name: string;
  lang: string;
}

const LANG_RANK: Array<[RegExp, number]> = [
  [/^en[-_]NG/i, 0], // Nigerian English, when the device has it
  [/^en[-_](GB|ZA|KE|GH)/i, 1], // closest accents to what Nigerian students hear
  [/^en[-_]US/i, 2],
  [/^en[-_](AU|IN|IE|NZ)/i, 3],
  [/^en/i, 4],
];
const QUALITY = /natural|neural|premium|enhanced|google/i;

/** The most natural English voice available, or null (the browser then uses its default). */
export function pickVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  let best: { voice: T; score: number } | null = null;
  for (const voice of voices) {
    const rank = LANG_RANK.find(([re]) => re.test(voice.lang))?.[1];
    if (rank === undefined) continue;
    const score = rank * 10 + (QUALITY.test(voice.name) ? 0 : 5);
    if (!best || score < best.score) best = { voice, score };
  }
  return best?.voice ?? null;
}
