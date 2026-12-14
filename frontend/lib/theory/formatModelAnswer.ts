/**
 * Stored mark schemes are often typed as ONE run-on paragraph:
 *   "(a) Slant height: l² = 48² + 14² = 2500 → l = 50 m. Curved surface area … (b) Let Sesay’s age be x …"
 * That is hard for a student to follow. This lays it out the way a worked solution is read: each part under its
 * own heading, one step per line. It only reformats; no wording or working is changed.
 *
 * Text the author already laid out (line breaks, lists, headings, tables) is returned untouched.
 */

const PART_MARKER = /(^|[.!?…)\]]\s+)(\((?:[a-z]|[ivx]{1,4})\))(?=\s)/gi;
const STEP_BREAK = /(?<=[.!?])\s+(?=[A-Z(“‘])/;

function alreadyLaidOut(text: string): boolean {
  return /\n/.test(text) || /^\s*([-*•]|\d+[.)])\s/m.test(text) || /^#{1,6}\s/m.test(text) || text.includes("|---");
}

export function formatModelAnswer(raw: string | null | undefined, opts: { hideLeadingPartLabel?: boolean } = {}): string {
  let text = (raw ?? "").replace(/\r\n/g, "\n").trim();
  if (!text) return "";
  if (alreadyLaidOut(text)) return text;

  // 1. Every part marker starts its own block.
  text = text.replace(PART_MARKER, "$1\n\n$2");
  const blocks = text
    .split(/\n\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const out: string[] = [];
  blocks.forEach((block, i) => {
    let body = block;
    let heading = "";
    const m = body.match(/^(\((?:[a-z]|[ivx]{1,4})\))\s+/i);
    if (m) {
      heading = m[1];
      body = body.slice(m[0].length);
    }
    const steps = body
      .split(STEP_BREAK)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => `- ${s}`);
    const hide = opts.hideLeadingPartLabel && i === 0;
    out.push([heading && !hide ? `**${heading}**` : "", ...steps].filter(Boolean).join("\n"));
  });
  return out.join("\n\n");
}
