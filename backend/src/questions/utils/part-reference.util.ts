import { EssayPart } from '../types/essay-part.interface';
import { flattenEssayParts } from './flatten-essay-parts.util';

/**
 * A theory/practical question stores ONE mark scheme (and one stored explanation) for the whole question, e.g.
 * "(a) Slant height ... = 50 m. ... (b) Let Sesay's age be x ...". Each answer part must only ever be marked,
 * shown and explained against ITS OWN slice of it — otherwise part (b) is marked against part (a)'s working.
 *
 * Precedence for a part's reference text:
 *   1. the part's own `modelAnswer` (when the admin authored one),
 *   2. its slice cut out of the question-level text by the part labels ("(a)", "(b)", "(i)" …),
 *   3. otherwise the whole text, flagged `scope: 'question'` so callers can say so honestly instead of
 *      presenting it as this part's answer.
 */
export interface PartReference {
  text: string | null;
  scope: 'part' | 'question';
}

interface ChainLink {
  part: EssayPart;
  siblings: EssayPart[];
}

/** "(a)" → "a", "(ii)" → "ii", "7." → "7". */
function core(label: string): string {
  return label.replace(/[()\s.:]/g, '').toLowerCase();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Where the marker for `label` starts in `text` at or after `from`: "(b)" after whitespace/punctuation, or "b." / "b)" at a line start. */
function findMarker(text: string, label: string, from: number): { index: number; length: number } | null {
  const c = escapeRegex(core(label));
  if (!c) return null;
  const re = new RegExp(String.raw`(^|[\s.;:,])(\(${c}\)|(?<=\n)${c}[.)](?=\s))`, 'gi');
  re.lastIndex = from;
  const m = re.exec(text);
  if (!m) return null;
  const index = m.index + m[1].length;
  return { index, length: m[2].length };
}

function findChain(parts: EssayPart[], path: string, parentPath = ''): ChainLink[] | null {
  for (const part of parts) {
    const here = parentPath ? `${parentPath}.${part.label}` : part.label;
    if (here === path) return [{ part, siblings: parts }];
    if (part.children?.length) {
      const sub = findChain(part.children, path, here);
      if (sub) return [{ part, siblings: parts }, ...sub];
    }
  }
  return null;
}

/** Cuts the slice of `text` that belongs to the part at `chain`, or null when the labels can't be found in it. */
function isolate(text: string, chain: ChainLink[]): string | null {
  let seg = text;
  for (const { part, siblings } of chain) {
    const start = findMarker(seg, part.label, 0);
    if (!start) {
      // A level with no siblings (e.g. one wrapper "Question 7") needn't appear in the text at all.
      if (siblings.length === 1) continue;
      return null;
    }
    let end = seg.length;
    const idx = siblings.indexOf(part);
    for (const next of siblings.slice(idx + 1)) {
      const nm = findMarker(seg, next.label, start.index + start.length);
      if (nm) {
        end = nm.index;
        break;
      }
    }
    seg = seg.slice(start.index, end);
  }
  const out = seg.trim();
  return out || null;
}

/**
 * `source` is the question-level text (mark scheme or stored explanation); `explicit` the part's own authored text.
 * A question with a single answerable part just uses the question-level text as that part's.
 */
export function partReference(
  source: string | null | undefined,
  structure: EssayPart[] | null | undefined,
  path: string | undefined,
  explicit?: string | null,
): PartReference {
  const own = explicit?.trim();
  if (own) return { text: own, scope: 'part' };
  const text = source?.trim() || null;
  if (!text) return { text: null, scope: 'part' };
  const leaves = flattenEssayParts(structure);
  if (leaves.length <= 1 || path === undefined) return { text, scope: 'part' };
  const chain = findChain(structure ?? [], path);
  if (!chain) return { text, scope: 'question' };
  const slice = isolate(text, chain);
  return slice ? { text: slice, scope: 'part' } : { text, scope: 'question' };
}

/** The leaf's own authored model answer, if any (walks the same tree flattenEssayParts does). */
export function leafModelAnswer(structure: EssayPart[] | null | undefined, path: string): string | null {
  const chain = structure ? findChain(structure, path) : null;
  const m = chain?.[chain.length - 1]?.part.modelAnswer;
  return typeof m === 'string' && m.trim() ? m.trim() : null;
}
