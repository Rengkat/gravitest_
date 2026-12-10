// Unit tests for the pure rules behind "Where is Madam Koi Koi?" (settings validation,
// scoring, achievements, choice building, server clock). No Nest/DB needed.
import * as assert from 'node:assert/strict';
import * as R from './karmen-rules';

const D = R.DEFAULT_KARMEN_SETTINGS;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

test('defaults are valid', () => {
  assert.deepEqual(R.validateKarmenSettings(D), []);
});

test('merge fills nested gaps from older stored settings', () => {
  const m = R.mergeKarmenSettings({ timerSeconds: 45, points: { correctBase: 200 } as never });
  assert.equal(m.timerSeconds, 45);
  assert.equal(m.points.correctBase, 200);
  assert.equal(m.points.streakBonus, 300, 'untouched nested defaults survive');
  assert.equal(m.finalChase.clues, 3);
});

test('validation catches settings that would break a game', () => {
  const bad = (patch: (s: R.KarmenSettings) => void) => { const s = clone(D); patch(s); return R.validateKarmenSettings(s); };
  assert.ok(bad((s) => { s.gameLength = 2; }).length);
  assert.ok(bad((s) => { s.timerSeconds = 5; }).length);
  assert.ok(bad((s) => { s.choicesPerQuestion = 9; }).length);
  assert.ok(bad((s) => { s.finalChase.clues = 9; }).length);
  assert.ok(bad((s) => { s.finalChase.passOnTimeout = 5; }).length);
  assert.ok(bad((s) => { s.clueTemplates.round = 'no placeholder'; }).some((m) => /\{clue\}/.test(m)));
  assert.ok(bad((s) => { s.achievements[0].key = 'Bad Key'; }).length);
  assert.ok(bad((s) => { s.achievements.push(clone(s.achievements[0])); }).some((m) => /Duplicate/.test(m)));
  assert.ok(bad((s) => { s.interrogationEvery = 99; }).length);
  assert.ok(bad((s) => { s.title = '  '; }).length);
});

test('structure: the last state is the final chase only when enabled', () => {
  assert.equal(R.normalRounds(D), 9);
  const noChase = clone(D); noChase.finalChase.enabled = false;
  assert.equal(R.normalRounds(noChase), 10);
});

test('interrogation is offered on every 3rd round, never the first or the final chase', () => {
  const due = [...Array(10).keys()].filter((i) => R.interrogationDue(i, 3, 9));
  assert.deepEqual(due, [3, 6]);
  assert.deepEqual([...Array(10).keys()].filter((i) => R.interrogationDue(i, 0, 9)), []);
});

test('scoring matches the prototype: 100 + 3/sec, +300 on every 3rd correct in a row', () => {
  assert.deepEqual(R.scoreForCorrect(D.points, 20, 1), { points: 160, streakBonus: false });
  assert.deepEqual(R.scoreForCorrect(D.points, 20, 3), { points: 460, streakBonus: true });
  assert.deepEqual(R.scoreForCorrect(D.points, 0, 6), { points: 400, streakBonus: true });
  assert.equal(R.scoreForCorrect(D.points, -5, 1).points, 100, 'negative time never subtracts');
});

test('xp has a floor', () => {
  assert.equal(R.xpForScore(0, 20, 5), 5);
  assert.equal(R.xpForScore(2000, 20, 5), 100);
});

test('achievements: thresholds, no repeats, win-only ones need a win', () => {
  const ids = (ctx: R.AchievementContext, held: string[] = []) => R.evaluateAchievements(D.achievements, ctx, held);
  assert.deepEqual(ids({ answer: { secondsLeft: 27, streak: 1 } }), ['instant-intel']);
  assert.deepEqual(ids({ answer: { secondsLeft: 3, streak: 5 } }), ['lightning-tracker', 'bronze-brain']);
  assert.deepEqual(ids({ answer: { secondsLeft: 3, streak: 5 } }, ['bronze-brain']), ['lightning-tracker']);
  assert.deepEqual(ids({ won: true }), ['case-closed']);
  assert.deepEqual(ids({ answer: { secondsLeft: 15, streak: 2 } }), []);
});

test('clue plan uses every clue type before repeating', () => {
  const plan = R.planClueFields(10);
  assert.equal(plan.length, 10);
  for (let i = 0; i + 5 <= 10; i += 5) assert.equal(new Set(plan.slice(i, i + 5)).size, 5);
});

test('choices: correct included, decoys first, unique, right size, bad decoys ignored', () => {
  const all = ['lagos', 'ogun', 'oyo', 'rivers', 'kano', 'abia', 'enugu'];
  for (let n = 0; n < 200; n++) {
    const c = R.buildChoiceKeys('lagos', ['ogun', 'oyo', 'rivers'], all, 4);
    assert.equal(c.length, 4); assert.equal(new Set(c).size, 4);
    assert.ok(c.includes('lagos'));
    assert.deepEqual([...c].sort(), ['lagos', 'ogun', 'oyo', 'rivers'], 'admin decoys are used when there are enough');
  }
  const c2 = R.buildChoiceKeys('lagos', ['ogun', 'atlantis', 'lagos'], all, 4);
  assert.equal(c2.length, 4); assert.ok(!c2.includes('atlantis')); assert.equal(c2.filter((x) => x === 'lagos').length, 1);
  assert.equal(R.buildChoiceKeys('lagos', [], ['lagos', 'ogun'], 4).length, 2, 'cannot invent options the map lacks');
  assert.equal(R.buildChoiceKeys('lagos', [], all, 6).length, 6);
});

test('server clock: seconds left, expiry grace, believable time-up', () => {
  const t0 = new Date('2026-01-01T00:00:00Z');
  const at = (s: number) => new Date(t0.getTime() + s * 1000);
  assert.equal(R.secondsLeft(t0, 30, at(10)), 20);
  assert.equal(R.secondsLeft(t0, 30, at(99)), 0);
  assert.equal(R.secondsLeft(t0, 30, at(-5)), 30, 'a clock that starts in the future never exceeds the limit');
  assert.equal(R.isExpired(t0, 30, at(32)), false);
  assert.equal(R.isExpired(t0, 30, at(34)), true);
  assert.equal(R.timeUpIsBelievable(t0, 30, at(10)), false);
  assert.equal(R.timeUpIsBelievable(t0, 30, at(28.5)), true);
});

test('final chase: all clues must be right; on timeout the pass mark applies', () => {
  assert.equal(R.finalChaseWon(3, 3, true, 2), true);
  assert.equal(R.finalChaseWon(2, 3, true, 2), false, 'finishing with a miss is a loss (prototype rule)');
  assert.equal(R.finalChaseWon(2, 3, false, 2), true, 'clock ran out at the pass mark');
  assert.equal(R.finalChaseWon(1, 3, false, 2), false);
});

test('template fills character and clue everywhere', () => {
  assert.equal(R.fillTemplate('{character}: {clue} ({character})', 'Koi', 'x'), 'Koi: x (Koi)');
});

test('map settings validate and merge', () => {
  const m = R.mergeKarmenSettings({ map: { viewBox: '0 0 100 80', zoneNames: { nw: 'NW' } } });
  assert.equal(m.map.zoneNames.nw, 'NW');
  assert.equal(m.map.zoneNames.se, 'South East');
  const bad = clone(D); bad.map.viewBox = 'nonsense';
  assert.ok(R.validateKarmenSettings(bad).some((x) => /viewBox/.test(x)));
});

test('clue html: only strong/em/br survive', () => {
  assert.equal(R.sanitizeClueHtml('She ate <strong>Suya</strong> and said <em>E don do</em><br>ok'), 'She ate <strong>Suya</strong> and said <em>E don do</em><br>ok');
  assert.equal(R.sanitizeClueHtml('<img src=x onerror=alert(1)><script>x</script>'), '&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;x&lt;/script&gt;');
  assert.equal(R.sanitizeClueHtml('Tom & Jerry'), 'Tom &amp; Jerry');
});

test('svg avatars: plain art passes; anything executable is refused', () => {
  const ok = '<svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="15" r="9" fill="#6B3410"/></svg>';
  assert.equal(R.sanitizeSvg(ok), ok);
  assert.equal(R.sanitizeSvg(null), null);
  assert.equal(R.sanitizeSvg('<div>no</div>'), null);
  assert.equal(R.sanitizeSvg('<svg><script>alert(1)</script></svg>'), null);
  assert.equal(R.sanitizeSvg('<svg onload="x()"><rect/></svg>'), null);
  assert.equal(R.sanitizeSvg('<svg><a href="javascript:alert(1)"><rect/></a></svg>'), null);
  assert.equal(R.sanitizeSvg('<svg><foreignObject><div/></foreignObject></svg>'), null);
});

test('clue variants are cleaned and bounded', () => {
  const ok = R.cleanClueVariants({ clueFood: ['  Jollof  ', 'jollof', '', 'Suya'] });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.value.clueFood, ['Jollof', 'Suya'], 'trimmed, de-duplicated, blanks dropped');
  assert.ok(R.cleanClueVariants({ nope: ['x'] }).errors.length, 'unknown field');
  assert.ok(R.cleanClueVariants({ clueFood: 'x' }).errors.length, 'not a list');
  assert.ok(R.cleanClueVariants({ clueFood: Array.from({ length: 9 }, (_, i) => `v${i}`) }).errors.length, 'too many');
  assert.ok(R.cleanClueVariants({ clueFood: ['x'.repeat(501)] }).errors.length, 'too long');
  assert.deepEqual(R.cleanClueVariants(undefined).value, {});
});

test('pickClueText is stable per seed and can reach every wording', () => {
  assert.equal(R.pickClueText('main', undefined, 's'), 'main');
  assert.equal(R.pickClueText('main', ['a', 'b'], 'seed-1'), R.pickClueText('main', ['a', 'b'], 'seed-1'));
  const seen = new Set(Array.from({ length: 60 }, (_, i) => R.pickClueText('main', ['a', 'b'], `g${i}`)));
  assert.deepEqual([...seen].sort(), ['a', 'b', 'main']);
});

test('preferUnseen puts new cases first and tops up from seen ones', () => {
  const cases = ['1', '2', '3', '4', '5'].map((id) => ({ id }));
  const out = R.preferUnseen(cases, new Set(['1', '2']), 4);
  assert.equal(out.length, 4);
  assert.deepEqual(out.slice(0, 3).map((c) => c.id).sort(), ['3', '4', '5']);
  assert.equal(R.preferUnseen(cases, new Set(['1', '2', '3', '4', '5']), 3).length, 3);
});
