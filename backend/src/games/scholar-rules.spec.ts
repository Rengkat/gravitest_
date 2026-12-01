// Unit tests for the pure rules behind Who Wants to Be a Scholar (settings validation, prizes,
// difficulty tiers, lifeline hints, server clock). No Nest/DB needed.
import * as assert from 'node:assert/strict';
import * as R from './scholar-rules';

const D = R.DEFAULT_SCHOLAR_SETTINGS;

test('defaults are valid and match the prototype ladder', () => {
  assert.deepEqual(R.validateSettings(D), []);
  assert.equal(D.prizeLadder[14], 1_000_000);
});

test('validation catches the admin mistakes that would break a game', () => {
  assert.ok(R.validateSettings({ ...D, questionsPerGame: 10 }).some((e) => /one prize per question/.test(e)));
  assert.ok(R.validateSettings({ ...D, prizeLadder: [...D.prizeLadder.slice(0, 14), 15000] }).some((e) => /increase/.test(e)));
  assert.ok(R.validateSettings({ ...D, milestoneIndexes: [4, 15] }).some((e) => /milestone/i.test(e)));
  assert.ok(R.validateSettings({ ...D, milestoneIndexes: [4, 4] }).some((e) => /unique/i.test(e)));
  assert.ok(R.validateSettings({ ...D, timePerQuestionSec: 5 }).length > 0);
  assert.deepEqual(R.validateSettings({ ...D, timePerQuestionSec: 0 }), []);
  assert.ok(R.validateSettings({ ...D, questionsPerGame: 3, prizeLadder: [1, 2, 3], milestoneIndexes: [] }).length > 0);
});

test('guaranteed prize follows the sample (index is the question you are ON)', () => {
  const g = (i: number) => R.guaranteedPrize(D.prizeLadder, D.milestoneIndexes, i);
  assert.equal(g(0), 0);
  assert.equal(g(4), 0);      // on Q5, hasn't cleared it yet
  assert.equal(g(5), 5000);   // cleared Q5
  assert.equal(g(9), 5000);
  assert.equal(g(10), 25000);
  assert.equal(g(14), 25000);
});

test('walk-away modes', () => {
  assert.equal(R.walkAwayPrize(D.prizeLadder, D.milestoneIndexes, 7, 'guaranteed'), 5000);
  assert.equal(R.walkAwayPrize(D.prizeLadder, D.milestoneIndexes, 7, 'current'), 10000);
  assert.equal(R.walkAwayPrize(D.prizeLadder, D.milestoneIndexes, 0, 'current'), 0);
});

test('xp has a floor', () => {
  assert.equal(R.xpForPrize(0, 1000, 5), 5);
  assert.equal(R.xpForPrize(1_000_000, 1000, 5), 1000);
});

test('tier counts add up for any game length', () => {
  for (let n = 5; n <= 30; n++) {
    const c = R.tierCounts(n);
    assert.equal(c.easy + c.medium + c.hard, n);
  }
  assert.deepEqual(R.tierCounts(15), { easy: 5, medium: 5, hard: 5 });
});

test('planTiers escalates, and falls back when a tier is thin', () => {
  assert.deepEqual(R.planTiers({ easy: 9, medium: 9, hard: 9 }, 6), ['easy', 'easy', 'medium', 'medium', 'hard', 'hard']);
  const only = R.planTiers({ easy: 0, medium: 20, hard: 0 }, 15)!;
  assert.equal(only.length, 15);
  assert.ok(only.every((t) => t === 'medium'));
  const thinHard = R.planTiers({ easy: 10, medium: 10, hard: 1 }, 15)!;
  assert.equal(thinHard.filter((t) => t === 'hard').length, 1);
  assert.equal(R.planTiers({ easy: 3, medium: 3, hard: 3 }, 15), null);
});

test('50:50 never removes the correct answer and leaves exactly 2', () => {
  for (let k = 0; k < 200; k++) {
    for (const correct of ['A', 'B', 'C', 'D']) {
      const removed = R.fiftyFifty(['A', 'B', 'C', 'D'], correct);
      assert.equal(removed.length, 2);
      assert.ok(!removed.includes(correct));
    }
  }
  const e = R.fiftyFifty(['A', 'B', 'C', 'D', 'E'], 'E');
  assert.equal(e.length, 2);
  assert.equal(R.fiftyFifty(['A', 'B'], 'A').length, 0, 'two-option question: nothing sensible to remove');
});

test('phone friend points at the real answer, 65-84%', () => {
  for (let k = 0; k < 200; k++) {
    const h = R.phoneHint('C');
    assert.equal(h.label, 'C');
    assert.ok(h.confidence >= 65 && h.confidence <= 84);
  }
});

test('audience poll sums to 100, favours the correct option, respects 50:50', () => {
  for (let k = 0; k < 500; k++) {
    const p = R.audiencePoll(['A', 'B', 'C', 'D'], 'B');
    assert.equal(Object.values(p).reduce((a, b) => a + b, 0), 100);
    assert.ok(p.B >= 53 && p.B <= 76);
    assert.ok(Object.values(p).every((v) => v >= 1));
    const q = R.audiencePoll(['A', 'B', 'C', 'D'], 'B', ['A', 'D']);
    assert.equal(q.A, 0); assert.equal(q.D, 0);
    assert.equal(q.B + q.C, 100);
    assert.ok(q.C >= 1);
  }
});

test('timer: remaining, untimed, and grace', () => {
  const t0 = new Date('2026-01-01T00:00:00Z');
  const at = (s: number) => new Date(t0.getTime() + s * 1000);
  assert.equal(R.secondsRemaining(t0, 60, at(10)), 50);
  assert.equal(R.secondsRemaining(t0, 60, at(90)), 0);
  assert.equal(R.secondsRemaining(t0, 0, at(90)), null);
  assert.equal(R.hasTimedOut(t0, 60, at(62)), false, 'inside 3s grace');
  assert.equal(R.hasTimedOut(t0, 60, at(64)), true);
  assert.equal(R.hasTimedOut(t0, 0, at(9999)), false);
});

test('shuffle is a permutation', () => {
  const a = [1, 2, 3, 4, 5, 6];
  assert.deepEqual([...R.shuffle(a)].sort(), a);
});

test('a clock that starts in the future never reports more than the limit', () => {
  const t0 = new Date('2026-01-01T00:00:03Z');
  assert.equal(R.secondsRemaining(t0, 60, new Date('2026-01-01T00:00:00Z')), 60);
  assert.equal(R.hasTimedOut(t0, 60, new Date('2026-01-01T00:01:05Z')), false);
  assert.equal(R.hasTimedOut(t0, 60, new Date('2026-01-01T00:01:07Z')), true);
  assert.ok(R.QUESTION_CLOCK_DELAY_MS.next >= 2500, 'must cover the client reveal animation');
});
