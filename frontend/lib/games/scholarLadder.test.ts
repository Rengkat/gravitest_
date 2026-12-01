import { test } from "vitest";
import assert from "node:assert/strict";
import * as L from "./scholarLadder";

const increasing = (a: number[]) => a.every((v, i) => i === 0 || v > a[i - 1]);

test('generateLadder is strictly increasing, ends on top, for every game length', () => {
  for (let n = 5; n <= 30; n++) {
    for (const top of [100000, 1000000, 5000000]) {
      const l = L.generateLadder(n, top);
      assert.equal(l.length, n);
      assert.ok(increasing(l), `n=${n} top=${top}: ${l}`);
      assert.equal(l[n - 1], top);
      assert.ok(l.every((v) => Number.isInteger(v) && v > 0));
    }
  }
});

test('15 questions up to 1m starts at 500 and looks like a real ladder', () => {
  const l = L.generateLadder(15, 1_000_000);
  assert.equal(l[0], 500);
  assert.ok(l[7] > 5000 && l[7] < 30000, String(l[7]));
});

test('tiny top prize still yields a valid ladder', () => {
  const l = L.generateLadder(10, 50);
  assert.ok(increasing(l));
  assert.equal(l[9], 50);
});

test('default milestones match the prototype for 15 and stay in range', () => {
  assert.deepEqual(L.defaultMilestones(15), [4, 9, 14]);
  for (let n = 5; n <= 30; n++) {
    const m = L.defaultMilestones(n);
    assert.ok(m.every((x) => x >= 0 && x < n));
    assert.equal(new Set(m).size, m.length);
  }
});

test('ladderProblems agrees with what the server rejects', () => {
  assert.deepEqual(L.ladderProblems(L.DEFAULT_LADDER_15, [4, 9, 14], 15), []);
  assert.ok(L.ladderProblems([1, 2], [0], 3).length > 0);
  assert.ok(L.ladderProblems([1, 3, 2], [0], 3).some((e) => /higher/.test(e)));
  assert.ok(L.ladderProblems([1, 2, 3], [5], 3).some((e) => /milestone/.test(e)));
});
