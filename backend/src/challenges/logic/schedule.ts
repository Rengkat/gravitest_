import type { Recurrence } from '../challenge.types';

export type Phase = 'not_open' | 'registration' | 'live' | 'ended';

/**
 * The student's deadline: their own timer, but never past the moment the whole challenge closes — a student
 * who starts one minute before closing gets one minute, not the full duration.
 */
export function computeDeadline(startedAt: Date, durationMinutes: number, endsAt: Date): Date {
  const own = startedAt.getTime() + durationMinutes * 60_000;
  return new Date(Math.min(own, endsAt.getTime()));
}

export function secondsBetween(from: Date, to: Date): number {
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000));
}

/** Adds calendar months in UTC, clamping the day (31 Jan + 1 month = 28/29 Feb, not 3 Mar). */
export function addMonthsUTC(d: Date, months: number): Date {
  const out = new Date(d.getTime());
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, lastDay));
  return out;
}

/** The next occurrence's window: the start moves by one interval, and the window keeps its length. */
export function nextWindow(startsAt: Date, endsAt: Date, recurrence: Exclude<Recurrence, 'none'>): { startsAt: Date; endsAt: Date } {
  const length = endsAt.getTime() - startsAt.getTime();
  const next =
    recurrence === 'weekly'
      ? new Date(startsAt.getTime() + 7 * 24 * 3_600_000)
      : addMonthsUTC(startsAt, recurrence === 'monthly' ? 1 : 12);
  return { startsAt: next, endsAt: new Date(next.getTime() + length) };
}

export function phaseOf(
  now: Date,
  c: { registrationOpensAt: Date | null; startsAt: Date | null; endsAt: Date | null },
): Phase {
  if (c.endsAt && now >= c.endsAt) return 'ended';
  if (c.startsAt && now >= c.startsAt) return 'live';
  if (c.registrationOpensAt && now < c.registrationOpensAt) return 'not_open';
  return 'registration';
}
