// Hand-drawn SVG icons lifted verbatim from the prototype
// (gravitas-millionaire-v2.html) so the artwork is pixel-identical. They are
// static, developer-authored markup (never user input), which is why the
// components render them with dangerouslySetInnerHTML.
export const ICONS: Record<string, string> = {
  chem: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><circle cx="20" cy="20" r="17" stroke="currentColor" stroke-width="1.5"/><ellipse cx="20" cy="20" rx="6" ry="12" stroke="currentColor" stroke-width="1.5"/><ellipse cx="20" cy="20" rx="12" ry="6" stroke="currentColor" stroke-width="1.5"/><circle cx="20" cy="20" r="2.5" fill="currentColor"/></svg>`,
  math: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><rect x="4" y="4" width="32" height="32" rx="4" stroke="currentColor" stroke-width="1.5"/><path d="M12 20h16M20 12v16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 30l4-4M16 30l-4-4M24 12l8 8M24 20l8-8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  phys: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><path d="M20 4v32M4 20h32" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="20" cy="20" r="10" stroke="currentColor" stroke-width="1.5"/><path d="M20 10l3 5-3 5-3-5z" fill="currentColor"/></svg>`,
  bio: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><ellipse cx="20" cy="20" rx="10" ry="15" stroke="currentColor" stroke-width="1.5"/><ellipse cx="20" cy="20" rx="10" ry="15" stroke="currentColor" stroke-width="1.5" transform="rotate(60 20 20)"/><ellipse cx="20" cy="20" rx="10" ry="15" stroke="currentColor" stroke-width="1.5" transform="rotate(120 20 20)"/><circle cx="20" cy="20" r="3" fill="currentColor"/></svg>`,
  eng: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><rect x="6" y="4" width="28" height="32" rx="3" stroke="currentColor" stroke-width="1.5"/><path d="M12 13h16M12 19h16M12 25h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  geo: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><circle cx="20" cy="20" r="15" stroke="currentColor" stroke-width="1.5"/><path d="M5 20h30M20 5c-4 4-6 9-6 15s2 11 6 15M20 5c4 4 6 9 6 15s-2 11-6 15" stroke="currentColor" stroke-width="1.5"/><path d="M8 13h24M8 27h24" stroke="currentColor" stroke-width="1"/></svg>`,
  hist: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><circle cx="20" cy="20" r="15" stroke="currentColor" stroke-width="1.5"/><path d="M20 10v10l6 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 7l4 4M5 20H2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  econ: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><path d="M6 32l8-10 6 4 8-12 6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="12" r="5" stroke="currentColor" stroke-width="1.5"/><path d="M20 9v6M18 11h4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  book: `<svg viewBox="0 0 40 40" fill="none" width="36" height="36"><path d="M6 8c4-3 10-3 14 0v24c-4-3-10-3-14 0V8z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M34 8c-4-3-10-3-14 0v24c4-3 10-3 14 0V8z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  ll50: `<svg viewBox="0 0 28 28" fill="none" width="22" height="22"><circle cx="14" cy="14" r="12" stroke="currentColor" stroke-width="1.5"/><text x="14" y="10" text-anchor="middle" font-size="7" fill="currentColor" font-family="sans-serif" font-weight="700">50</text><line x1="4" y1="14" x2="24" y2="14" stroke="currentColor" stroke-width="1.2"/><text x="14" y="22" text-anchor="middle" font-size="7" fill="currentColor" font-family="sans-serif" font-weight="700">50</text></svg>`,
  phone: `<svg viewBox="0 0 24 24" fill="none" width="22" height="22"><path d="M6.5 3h3l1.5 4-2 1.5c1 2 2.5 3.5 4.5 4.5L15 11l4 1.5v3C19 17 17 19 15 19 9 19 5 14 5 8c0-2 2-5 1.5-5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  crowd: `<svg viewBox="0 0 24 24" fill="none" width="22" height="22"><circle cx="8" cy="8" r="2.5" stroke="currentColor" stroke-width="1.5"/><circle cx="16" cy="8" r="2.5" stroke="currentColor" stroke-width="1.5"/><path d="M3 20c0-3 2-5 5-5h8c3 0 5 2 5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  skip: `<svg viewBox="0 0 24 24" fill="none" width="22" height="22"><path d="M5 5l10 7-10 7V5z" fill="currentColor"/><rect x="17" y="5" width="2.5" height="14" rx="1" fill="currentColor"/></svg>`,
  trophy: `<svg viewBox="0 0 64 64" fill="none" width="80" height="80"><path d="M20 8h24v20a12 12 0 01-24 0V8z" fill="#FFD700" stroke="#B8860B" stroke-width="1.5"/><path d="M8 10h12v12a6 6 0 01-12 0V10z" fill="#FFA500" stroke="#B8860B" stroke-width="1.2"/><path d="M44 10h12v12a6 6 0 01-12 0V10z" fill="#FFA500" stroke="#B8860B" stroke-width="1.2"/><path d="M32 36v10M24 52h16" stroke="#B8860B" stroke-width="2" stroke-linecap="round"/><path d="M26 46h12l2 6H24l2-6z" fill="#FFD700"/></svg>`,
  warn: `<svg viewBox="0 0 64 64" fill="none" width="72" height="72"><circle cx="32" cy="32" r="28" stroke="#FFA500" stroke-width="2"/><path d="M32 20v16M32 42v4" stroke="#FFA500" stroke-width="3" stroke-linecap="round"/></svg>`,
};

// Maps a backend Subject enum value to one of the prototype's icons where a
// sensible match exists; everything else (Government, Literature, Commerce,
// the Nigerian languages...) gets the generic open book.
const SUBJECT_ICON: Record<string, string> = {
  chemistry: "chem",
  mathematics: "math",
  further_mathematics: "math",
  physics: "phys",
  biology: "bio",
  english: "eng",
  geography: "geo",
  history: "hist",
  economics: "econ",
};

export function subjectIconKey(subject: string): string {
  return SUBJECT_ICON[subject] ?? "book";
}

export function subjectDisplayName(subject: string): string {
  return subject
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
