import { ChallengeInputError } from '../challenge.types';
import { gradeEntry, maxScore } from './scoring';
import { assignPrizes, rankEntries, topPercent } from './ranking';
import { buildAttemptOrder, seededShuffle } from './shuffle';
import { normalizePrizes, prizeForRank, prizePoolNaira } from './prizes';
import { addMonthsUTC, computeDeadline, nextWindow, phaseOf, secondsBetween } from './schedule';

const d = (s: string) => new Date(s);

describe('gradeEntry', () => {
  const qs = [
    { id: 'q1', correctLabel: 'A' },
    { id: 'q2', correctLabel: 'B' },
    { id: 'q3', correctLabel: 'C' },
    { id: 'q4', correctLabel: 'D' },
  ];

  it('counts right, wrong and skipped separately', () => {
    const g = gradeEntry(qs, { q1: 'A', q2: 'C', q3: null }, { pointsPerCorrect: 2, penaltyPerWrong: 0 });
    expect(g).toEqual({ score: 2, correct: 1, wrong: 1, unanswered: 2 });
  });

  it('applies negative marking to wrong answers only, never to skipped ones', () => {
    const g = gradeEntry(qs, { q1: 'A', q2: 'A', q3: 'A' }, { pointsPerCorrect: 1, penaltyPerWrong: 0.25 });
    expect(g.score).toBe(0.5); // 1 right - 2 wrong * 0.25
    expect(g.unanswered).toBe(1);
  });

  it('never goes below zero', () => {
    const g = gradeEntry(qs, { q1: 'B', q2: 'A', q3: 'A', q4: 'A' }, { pointsPerCorrect: 1, penaltyPerWrong: 1 });
    expect(g.score).toBe(0);
  });

  it('ignores answers to questions that are not in the challenge', () => {
    const g = gradeEntry(qs, { nope: 'A', q1: 'A' }, { pointsPerCorrect: 1, penaltyPerWrong: 0 });
    expect(g).toEqual({ score: 1, correct: 1, wrong: 0, unanswered: 3 });
  });

  it('rounds to 2 decimals and reports the maximum possible score', () => {
    expect(gradeEntry(qs, { q1: 'A', q2: 'A' }, { pointsPerCorrect: 1, penaltyPerWrong: 1 / 3 }).score).toBe(0.67);
    expect(maxScore(40, 2.5)).toBe(100);
  });
});

describe('rankEntries', () => {
  const e = (entryId: string, score: number, timeTakenSec: number, at: string) => ({ entryId, score, timeTakenSec, submittedAt: d(at) });

  it('orders by score, then speed, then earlier submission, then id — with unique ranks', () => {
    const ranked = rankEntries([
      e('c', 10, 300, '2026-01-01T10:00:00Z'),
      e('a', 12, 500, '2026-01-01T10:00:00Z'),
      e('b', 10, 200, '2026-01-01T10:05:00Z'), // same score as c but faster
      e('e', 10, 300, '2026-01-01T09:00:00Z'), // same score+time as c, submitted earlier
      e('d', 10, 300, '2026-01-01T10:00:00Z'), // exact tie with c: id decides
    ]);
    expect(ranked.map((r) => r.entryId)).toEqual(['a', 'b', 'e', 'c', 'd']);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it('is deterministic whatever order the entries arrive in', () => {
    const items = [e('x', 5, 10, '2026-01-01T00:00:00Z'), e('y', 5, 10, '2026-01-01T00:00:00Z'), e('z', 9, 99, '2026-01-02T00:00:00Z')];
    expect(rankEntries([...items].reverse()).map((r) => r.entryId)).toEqual(rankEntries(items).map((r) => r.entryId));
  });

  it('does not mutate its input', () => {
    const items = [e('a', 1, 1, '2026-01-01T00:00:00Z'), e('b', 2, 1, '2026-01-01T00:00:00Z')];
    rankEntries(items);
    expect(items[0].entryId).toBe('a');
  });

  it('assigns prize ranks only to places that have a prize', () => {
    const ranked = rankEntries([e('a', 3, 1, '2026-01-01T00:00:00Z'), e('b', 2, 1, '2026-01-01T00:00:00Z'), e('c', 1, 1, '2026-01-01T00:00:00Z')]);
    const prizes = assignPrizes(ranked, [{ rank: 1, title: 'x' }, { rank: 2, title: 'y' }]);
    expect([...prizes.entries()]).toEqual([['a', 1], ['b', 2]]);
  });

  it('computes an honest "top %"', () => {
    expect(topPercent(1, 3)).toBe(34);
    expect(topPercent(1, 100)).toBe(1);
    expect(topPercent(50, 100)).toBe(50);
    expect(topPercent(100, 100)).toBe(100);
    expect(topPercent(0, 0)).toBe(100);
  });
});

describe('shuffle', () => {
  it('is deterministic for a seed and different across seeds', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    expect(seededShuffle(items, 'a')).toEqual(seededShuffle(items, 'a'));
    expect(seededShuffle(items, 'a')).not.toEqual(seededShuffle(items, 'b'));
    expect([...seededShuffle(items, 'a')].sort((x, y) => x - y)).toEqual(items); // a permutation, nothing lost
  });

  it('gives each student their own question and option order, stably', () => {
    const qs = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, optionLabels: ['A', 'B', 'C', 'D'] }));
    const opts = { shuffleQuestions: true, shuffleOptions: true };
    const ada = buildAttemptOrder(qs, 'chal:ada', opts);
    const bayo = buildAttemptOrder(qs, 'chal:bayo', opts);
    expect(buildAttemptOrder(qs, 'chal:ada', opts)).toEqual(ada);
    expect(ada.questionOrder).not.toEqual(bayo.questionOrder);
    expect([...ada.questionOrder].sort()).toEqual(qs.map((q) => q.id).sort());
    expect([...ada.optionOrder.q3].sort()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('keeps the admin\'s order when shuffling is off', () => {
    const qs = [{ id: 'q1', optionLabels: ['A', 'B'] }, { id: 'q2', optionLabels: ['A', 'B'] }];
    const out = buildAttemptOrder(qs, 's', { shuffleQuestions: false, shuffleOptions: false });
    expect(out.questionOrder).toEqual(['q1', 'q2']);
    expect(out.optionOrder.q1).toEqual(['A', 'B']);
  });
});

describe('prizes', () => {
  it('accepts a clean ladder and returns it in rank order', () => {
    const out = normalizePrizes([{ rank: 2, title: ' ₦20,000 ' }, { rank: 1, title: '₦50,000', amountNaira: 50000.4 }]);
    expect(out).toEqual([{ rank: 1, title: '₦50,000', amountNaira: 50000 }, { rank: 2, title: '₦20,000' }]);
  });

  it('rejects gaps, repeats, blank titles, bad amounts and too many places', () => {
    expect(() => normalizePrizes([{ rank: 1, title: 'a' }, { rank: 3, title: 'b' }])).toThrow(ChallengeInputError);
    expect(() => normalizePrizes([{ rank: 1, title: 'a' }, { rank: 1, title: 'b' }])).toThrow(ChallengeInputError);
    expect(() => normalizePrizes([{ rank: 1, title: '  ' }])).toThrow(ChallengeInputError);
    expect(() => normalizePrizes([{ rank: 1, title: 'a', amountNaira: -5 }])).toThrow(ChallengeInputError);
    expect(() => normalizePrizes(Array.from({ length: 11 }, (_, i) => ({ rank: i + 1, title: 't' })))).toThrow(ChallengeInputError);
    expect(() => normalizePrizes('nope')).toThrow(ChallengeInputError);
  });

  it('treats no prizes as an empty list, and finds a prize by rank', () => {
    expect(normalizePrizes(undefined)).toEqual([]);
    const p = normalizePrizes([{ rank: 1, title: 'Gold' }]);
    expect(prizeForRank(1, p)?.title).toBe('Gold');
    expect(prizeForRank(2, p)).toBeNull();
    expect(prizeForRank(null, p)).toBeNull();
  });

  it('adds up the stated cash value', () => {
    expect(prizePoolNaira([{ rank: 1, title: 'a', amountNaira: 50000 }, { rank: 2, title: 'b' }, { rank: 3, title: 'c', amountNaira: 10000 }])).toBe(60000);
  });
});

describe('schedule', () => {
  it('gives a late starter only the time that is left, never more than the full duration', () => {
    const ends = d('2026-03-01T12:00:00Z');
    expect(computeDeadline(d('2026-03-01T10:00:00Z'), 30, ends)).toEqual(d('2026-03-01T10:30:00Z'));
    expect(computeDeadline(d('2026-03-01T11:50:00Z'), 30, ends)).toEqual(ends);
  });

  it('measures elapsed seconds, never negative', () => {
    expect(secondsBetween(d('2026-01-01T00:00:00Z'), d('2026-01-01T00:01:30Z'))).toBe(90);
    expect(secondsBetween(d('2026-01-01T00:01:00Z'), d('2026-01-01T00:00:00Z'))).toBe(0);
  });

  it('adds months without spilling into the next one', () => {
    expect(addMonthsUTC(d('2026-01-31T09:00:00Z'), 1)).toEqual(d('2026-02-28T09:00:00Z'));
    expect(addMonthsUTC(d('2028-01-31T09:00:00Z'), 1)).toEqual(d('2028-02-29T09:00:00Z'));
    expect(addMonthsUTC(d('2026-12-15T09:00:00Z'), 2)).toEqual(d('2027-02-15T09:00:00Z'));
  });

  it('moves a recurring window forward by one interval, keeping its length', () => {
    const s = d('2026-03-01T08:00:00Z');
    const e = d('2026-03-08T08:00:00Z');
    expect(nextWindow(s, e, 'weekly')).toEqual({ startsAt: d('2026-03-08T08:00:00Z'), endsAt: d('2026-03-15T08:00:00Z') });
    expect(nextWindow(s, e, 'monthly')).toEqual({ startsAt: d('2026-04-01T08:00:00Z'), endsAt: d('2026-04-08T08:00:00Z') });
    expect(nextWindow(s, e, 'yearly').startsAt).toEqual(d('2027-03-01T08:00:00Z'));
  });

  it('knows which phase a challenge is in', () => {
    const c = { registrationOpensAt: d('2026-03-01T00:00:00Z'), startsAt: d('2026-03-05T00:00:00Z'), endsAt: d('2026-03-06T00:00:00Z') };
    expect(phaseOf(d('2026-02-28T00:00:00Z'), c)).toBe('not_open');
    expect(phaseOf(d('2026-03-02T00:00:00Z'), c)).toBe('registration');
    expect(phaseOf(d('2026-03-05T00:00:00Z'), c)).toBe('live');
    expect(phaseOf(d('2026-03-06T00:00:00Z'), c)).toBe('ended');
    expect(phaseOf(d('2026-03-02T00:00:00Z'), { ...c, registrationOpensAt: null })).toBe('registration');
  });
});
