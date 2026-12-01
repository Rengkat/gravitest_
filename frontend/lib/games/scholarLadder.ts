// Helpers for the admin's prize-ladder editor ("Who Wants to Be a Scholar?").
// Pure functions so they can be unit-tested; the server re-validates everything.

export const DEFAULT_LADDER_15 = [
  500, 1000, 2000, 3000, 5000, 7500, 10000, 12500, 15000, 25000, 50000, 100000, 250000, 500000, 1000000,
];

/** Round to 2 significant figures (1234 -> 1200, 7499 -> 7500), the way prize ladders are usually written. */
function nice(v: number): number {
  if (v < 100) return Math.max(1, Math.round(v));
  const mag = Math.pow(10, Math.floor(Math.log10(v)) - 1);
  return Math.round(v / mag) * mag;
}

/**
 * A smooth, strictly increasing ladder of `n` prizes from `first` up to `top`
 * (geometric growth, rounded to tidy numbers). n=15, 500 → 1,000,000 gives a
 * ladder close to the classic one.
 */
export function generateLadder(n: number, top: number, first = 500): number[] {
  const count = Math.max(1, Math.floor(n));
  if (count === 1) return [top];
  const lo = Math.max(1, Math.min(first, top - (count - 1)));
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const raw = lo * Math.pow(top / lo, i / (count - 1));
    let v = i === count - 1 ? top : nice(raw);
    if (i > 0 && v <= out[i - 1]) v = out[i - 1] + (out[i - 1] < 1000 ? 100 : out[i - 1] < 100000 ? 500 : 5000);
    out.push(v);
  }
  // Rounding can push an earlier rung up to/past the top: squeeze back down if so.
  for (let i = count - 2; i >= 0; i--) {
    if (out[i] >= out[i + 1]) out[i] = Math.max(1, out[i + 1] - 1);
  }
  return out;
}

/** Evenly spaced milestones (thirds of the game, ending on the jackpot question), 0-based. */
export function defaultMilestones(n: number): number[] {
  if (n < 6) return [n - 1];
  const a = Math.round(n / 3) - 1;
  const b = Math.round((2 * n) / 3) - 1;
  return [...new Set([a, b, n - 1])].sort((x, y) => x - y);
}

/** Mirrors the server's checks so the admin sees problems before saving. */
export function ladderProblems(ladder: number[], milestones: number[], questions: number): string[] {
  const errs: string[] = [];
  if (ladder.length !== questions) errs.push("The ladder needs one prize per question.");
  if (ladder.some((p) => !Number.isInteger(p) || p < 0)) errs.push("Every prize must be a whole number of naira.");
  for (let i = 1; i < ladder.length; i++) {
    if (ladder[i] <= ladder[i - 1]) {
      errs.push(`Prize ${i + 1} must be higher than prize ${i}.`);
      break;
    }
  }
  if (milestones.some((m) => m < 0 || m >= questions)) errs.push("A milestone is outside the game.");
  return errs;
}
