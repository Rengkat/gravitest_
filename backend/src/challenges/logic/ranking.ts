import type { PrizeTier } from '../challenge.types';

export interface RankInput {
  entryId: string;
  score: number;
  /** Seconds the student actually spent. */
  timeTakenSec: number;
  submittedAt: Date;
}

export type Ranked<T extends RankInput> = T & { rank: number };

/**
 * Orders entries best-first and gives every one a UNIQUE rank, because prizes cannot be split by a tie:
 *   1. higher score
 *   2. less time taken            (the faster student wins a tie on score)
 *   3. earlier submission         (still tied: whoever finished first)
 *   4. entry id                   (last resort, so the result is deterministic and repeatable)
 * Re-running this on the same entries always gives the same ranking.
 */
export function rankEntries<T extends RankInput>(entries: readonly T[]): Ranked<T>[] {
  return [...entries]
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.timeTakenSec - b.timeTakenSec ||
        a.submittedAt.getTime() - b.submittedAt.getTime() ||
        (a.entryId < b.entryId ? -1 : a.entryId > b.entryId ? 1 : 0),
    )
    .map((e, i) => ({ ...e, rank: i + 1 }));
}

/** entryId -> prize rank, for ranks that have a prize. */
export function assignPrizes(ranked: readonly { entryId: string; rank: number }[], prizes: readonly PrizeTier[]): Map<string, number> {
  const prized = new Set(prizes.map((p) => p.rank));
  return new Map(ranked.filter((r) => prized.has(r.rank)).map((r) => [r.entryId, r.rank]));
}

/** "Top 12%" — 1 = best. Rounds up so rank 1 of 3 is "Top 34%", never a flattering 0%. */
export function topPercent(rank: number, total: number): number {
  if (total <= 0 || rank <= 0) return 100;
  return Math.min(100, Math.max(1, Math.ceil((rank / total) * 100)));
}
