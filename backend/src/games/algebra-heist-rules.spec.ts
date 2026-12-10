// Unit tests for the pure rules behind Biodun's Algebra Heist. No Nest/DB needed.
import * as assert from 'node:assert/strict';
import * as R from './algebra-heist-rules';

const D = R.DEFAULT_HEIST_SETTINGS;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
// Deterministic rng so shuffles are repeatable.
const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('defaults are valid', () => {
  assert.deepEqual(R.validateHeistSettings(D), []);
});

test('merge keeps stored values and fills gaps', () => {
  const m = R.mergeHeistSettings({ maxHints: 1, scoring: { doorBase: 9 } });
  assert.equal(m.maxHints, 1);
  assert.equal(m.scoring.doorBase, 9);
  assert.equal(m.scoring.streakBonus, D.scoring.streakBonus);
  assert.equal(R.mergeHeistSettings(null).roomCount, D.roomCount);
});

test('door clock grows with step count and is per room', () => {
  assert.equal(R.doorTimeSec(D, 1, 1), D.roomTimes[0]);
  assert.equal(R.doorTimeSec(D, 1, 3), D.roomTimes[0] + 2 * D.extraSecondsPerStep);
  assert.ok(R.doorTimeSec(D, 5, 2) < R.doorTimeSec(D, 1, 2));
});

test('server clock counts penalties as elapsed time', () => {
  const t0 = new Date('2026-01-01T00:00:00Z');
  const at = (s: number) => new Date(t0.getTime() + s * 1000);
  assert.equal(R.secondsLeftOf(t0, 60, at(10), 0), 50);
  assert.equal(R.secondsLeftOf(t0, 60, at(10), 8), 42);
  assert.equal(R.secondsLeftOf(t0, 60, at(100), 0), 0);
  assert.equal(R.isDoorExpired(t0, 60, at(60), 0), false, 'grace period');
  assert.equal(R.isDoorExpired(t0, 60, at(62), 0), true);
  assert.equal(R.isDoorExpired(t0, 60, at(55), 8), true, 'penalty pushes it over');
});

test('a timeout claim is only believable once the clock ran down', () => {
  const t0 = new Date('2026-01-01T00:00:00Z');
  const at = (s: number) => new Date(t0.getTime() + s * 1000);
  assert.equal(R.isTimeoutBelievable(t0, 60, at(20), 0), false);
  assert.equal(R.isTimeoutBelievable(t0, 60, at(59), 0), true);
  assert.equal(R.isTimeoutBelievable(t0, 60, at(50), 10), true);
});

test('scoring rewards speed and streaks; xp has a floor', () => {
  assert.equal(R.scoreForDoor(D, 0, 0), D.scoring.doorBase);
  assert.ok(R.scoreForDoor(D, 40, 1) > R.scoreForDoor(D, 10, 1));
  assert.ok(R.scoreForDoor(D, 20, 3) > R.scoreForDoor(D, 20, 1));
  assert.equal(R.xpForScore(D, 100, 0), 0);
  assert.equal(R.xpForScore(D, 1, 1), D.minXp);
});

test('danger rises with mistakes and is capped', () => {
  assert.equal(R.dangerOf(D, 0, 0), 0);
  assert.ok(R.dangerOf(D, 1, 0) > 0);
  assert.ok(R.dangerOf(D, 1, 1) > R.dangerOf(D, 1, 0));
  assert.ok(R.dangerOf(D, 99, 99) <= 0.9);
});

test('tile bank holds every step once, borrows decoys, never duplicates', () => {
  const steps = ['x + 3 = 7', 'x = 4'];
  const bank = R.buildTileBank(steps, ['x = 10', 'x = 4'], [['x = 4', 'x = 9', 'x = 11'], ['x - 2 = 1']], 2, seeded());
  assert.equal(new Set(bank).size, bank.length);
  for (const s of steps) assert.ok(bank.includes(s));
  assert.ok(bank.includes('x = 10'));
  assert.equal(bank.length, 2 + 1 + 2, 'steps + distinct distractor + 2 borrowed');
  assert.equal(R.buildTileBank(steps, ['a', 'b'], [['q']], 0, seeded()).length, 4);
});

test('selectEquations is distinct, prefers unseen, and falls back', () => {
  const row = (id: string, equation: string) => ({ id, equation });
  const pool = [row('1', 'x+1=2'), row('2', 'x + 1 = 2'), row('3', 'x+2=5'), row('4', 'x+3=5')];
  const picked = R.selectEquations(pool, [], 3, new Set(['3']), seeded());
  assert.equal(picked.length, 3);
  assert.equal(new Set(picked.map((p) => R.equationKey(p.equation))).size, 3);
  const filled = R.selectEquations(pool.slice(0, 1), [row('9', 'x=1'), row('8', 'x=2')], 3, new Set(), seeded());
  assert.equal(filled.length, 3);
  const unseen = R.selectEquations([row('1', 'a'), row('2', 'b')], [], 1, new Set(['1']), seeded());
  assert.equal(unseen[0].id, '2');
});

test('algebra checker accepts valid steps and flags wrong ones', () => {
  assert.equal(R.checkAlgebra('x + 3 = 7', ['x = 4']).ok, true);
  assert.equal(R.checkAlgebra('2x + 3 = 11', ['2x = 8', 'x = 4']).ok, true);
  const bad = R.checkAlgebra('x + 3 = 7', ['x = 5']);
  assert.equal(bad.ok, false);
  assert.ok(bad.warnings.length > 0);
});

test('equation input is trimmed and validated', () => {
  const clean = R.cleanEquationInput({ equation: ' x+1=2 ', steps: [' x = 1 '], distractors: ['x=2 ', ' x=3'] });
  assert.equal(clean.equation, 'x+1=2');
  assert.deepEqual(R.validateEquationInput(clean), []);
  assert.ok(R.validateEquationInput({ ...clean, distractors: ['x=2'] }).length, 'too few wrong tiles');
  assert.ok(R.validateEquationInput({ ...clean, steps: [] }).length, 'no steps');
  assert.ok(R.validateEquationInput({ ...clean, distractors: ['x = 1', 'x=3'] }).length, 'duplicate tile');
});
