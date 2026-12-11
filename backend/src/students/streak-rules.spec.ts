import {
  DEFAULT_STREAK_RULES as R,
  addGame,
  addSeconds,
  computePoints,
  dayCounts,
  markExam,
  mergeStreakRules,
  normaliseEngagement,
  validateStreakRules,
} from './streak-rules';

describe('streak rules', () => {
  it('a CBT alone is a full streak day', () => {
    const { total } = computePoints(markExam({}), R);
    expect(dayCounts(total, R)).toBe(true);
  });

  it('one game alone is not enough, two light activities are', () => {
    let e = addGame({});
    expect(dayCounts(computePoints(e, R).total, R)).toBe(false);
    e = addGame(e);
    expect(dayCounts(computePoints(e, R).total, R)).toBe(true);
  });

  it('a game plus a long-enough video counts; a short video does not', () => {
    const t0 = 1_000_000;
    let e = addGame({});
    for (let i = 0; i < 2; i++) e = addSeconds(e, 'media', 'v1', 60, t0 + i * 60_000).engagement;
    expect(computePoints(e, R).parts.media).toBe(0); // 120s < 180s
    e = addSeconds(e, 'media', 'v1', 60, t0 + 120_000).engagement;
    expect(computePoints(e, R).parts.media).toBe(50);
    expect(dayCounts(computePoints(e, R).total, R)).toBe(true);
  });

  it('caps one beat at 60s and by wall clock', () => {
    const a = addSeconds({}, 'reading', 'd1', 60, 1_000_000);
    expect(a.credited).toBe(60);
    const b = addSeconds(a.engagement, 'reading', 'd1', 60, 1_000_000 + 2_000); // 2s later
    expect(b.credited).toBe(7); // 2s elapsed + 5s slack
    const c = addSeconds({}, 'reading', 'd1', 9999, 1);
    expect(c.credited).toBe(60);
  });

  it('per-source cap stops one source from filling the day alone', () => {
    let e = {};
    for (let i = 0; i < 10; i++) e = addGame(e);
    expect(computePoints(e, R).parts.games).toBe(100);
    const strict = { ...R, perSourceCap: 40, dayThreshold: 100 };
    expect(computePoints(e, strict).parts.games).toBe(40);
  });

  it('same item watched repeatedly counts once', () => {
    let e = {};
    for (let i = 0; i < 10; i++) e = addSeconds(e, 'media', 'v1', 60, 1_000_000 + i * 60_000).engagement;
    expect(computePoints(e, R).parts.media).toBe(50);
  });

  it('merge ignores junk and out-of-range values', () => {
    const m = mergeStreakRules({ dayThreshold: -5, gamePoints: 'x', mediaMinSeconds: 240, enabled: false });
    expect(m.dayThreshold).toBe(R.dayThreshold);
    expect(m.gamePoints).toBe(R.gamePoints);
    expect(m.mediaMinSeconds).toBe(240);
    expect(m.enabled).toBe(false);
  });

  it('validation rejects an exam worth less than a day', () => {
    expect(validateStreakRules({ ...R, examPoints: 60 }).length).toBeGreaterThan(0);
    expect(validateStreakRules(R)).toEqual([]);
  });

  it('normaliseEngagement survives garbage', () => {
    expect(normaliseEngagement(null)).toEqual({});
    expect(normaliseEngagement({ games: -1, media: { a: { s: -3 } } })).toEqual({});
  });
});
