import { ChallengeInputError, LIMITS, type PrizeTier } from '../challenge.types';

/**
 * Cleans an admin's prize list: ranks must be 1, 2, 3… with no gaps or repeats (a prize for 3rd with none
 * for 2nd is almost always a typo), each with a title. Returns them in rank order.
 */
export function normalizePrizes(input: unknown): PrizeTier[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new ChallengeInputError('Prizes must be a list.');
  if (input.length > LIMITS.maxPrizeTiers) throw new ChallengeInputError(`At most ${LIMITS.maxPrizeTiers} prize places.`);

  const tiers = input.map((raw, i): PrizeTier => {
    const r = raw as Partial<PrizeTier> | null;
    const title = typeof r?.title === 'string' ? r.title.trim() : '';
    if (!title) throw new ChallengeInputError(`Prize ${i + 1} needs a title (for example "₦50,000 cash").`);
    const rank = Number(r?.rank);
    if (!Number.isInteger(rank) || rank < 1) throw new ChallengeInputError(`Prize ${i + 1} has an invalid place.`);
    const tier: PrizeTier = { rank, title: title.slice(0, 120) };
    if (typeof r?.description === 'string' && r.description.trim()) tier.description = r.description.trim().slice(0, 300);
    if (r?.amountNaira !== undefined && r.amountNaira !== null) {
      const amount = Number(r.amountNaira);
      if (!Number.isFinite(amount) || amount < 0) throw new ChallengeInputError(`Prize ${i + 1} has an invalid amount.`);
      tier.amountNaira = Math.round(amount);
    }
    return tier;
  });

  tiers.sort((a, b) => a.rank - b.rank);
  tiers.forEach((t, i) => {
    if (t.rank !== i + 1) throw new ChallengeInputError('Prize places must be 1st, 2nd, 3rd… in order, with no gaps or repeats.');
  });
  return tiers;
}

export function prizeForRank(rank: number | null | undefined, prizes: readonly PrizeTier[]): PrizeTier | null {
  if (!rank) return null;
  return prizes.find((p) => p.rank === rank) ?? null;
}

/** Total cash value of the prizes that state an amount (0 if none do). */
export function prizePoolNaira(prizes: readonly PrizeTier[]): number {
  return prizes.reduce((sum, p) => sum + (p.amountNaira ?? 0), 0);
}
