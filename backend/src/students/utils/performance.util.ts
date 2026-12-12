// Pure builders for the student performance dashboard. No database access here: the service loads the
// student's completed sessions and these functions turn them into the numbers the dashboard shows.
//
// Everything is computed from the sessions inside the chosen time window (and the exam / subject filters),
// so every card, chart and breakdown on the dashboard agrees with the same filters. "Trend" values compare
// against the previous window of the same length (e.g. last 30 days vs the 30 days before that).

export type Mastery = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export interface PerfSession {
  id: string;
  examType: string | null;
  subjects: string[] | null;
  questionType: string | null;
  mode: string | null;
  difficulty: string | null;
  sessionTitle: string | null;
  percentage: number;
  totalQuestions: number;
  questionsCorrect: number;
  timeSpentSeconds: number;
  createdAt: Date;
  subjectScores:
    | {
        subject: string;
        score: number; // questions answered well enough
        total: number;
        percentage: number;
        points?: number;
        maxPoints?: number;
      }[]
    | null;
  topicBreakdown:
    | {
        topic: string;
        total: number;
        correct: number;
        score: number;
        points?: number;
        maxPoints?: number;
      }[]
    | null;
}

export interface PerfFilters {
  examType?: string;
  subject?: string;
}

export const CUSTOM_EXAM = 'custom_exam';
export const ALL_TIME_DAYS = 3650;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round = (v: number): number => Math.round(v);
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const dayKey = (d: Date): string => d.toISOString().split('T')[0];

export function scoreToMastery(score: number): Mastery {
  if (score >= 85) return 'expert';
  if (score >= 70) return 'advanced';
  if (score >= 50) return 'intermediate';
  return 'beginner';
}

// ─── Per-session units ────────────────────────────────────────────────────────

interface Unit {
  subject: string; // '' when the session did not record a per-subject split
  total: number;
  correct: number;
  points: number;
  maxPoints: number;
  percentage: number;
  seconds: number;
}

interface Entry {
  s: PerfSession;
  units: Unit[]; // after the subject filter
  score: number; // the % this session counts for under the current filters
  total: number;
  correct: number;
  seconds: number;
  examKey: string;
}

function sessionUnits(s: PerfSession): Unit[] {
  const rows = (s.subjectScores ?? []).filter((r) => r && r.subject);
  const seconds = num(s.timeSpentSeconds);
  if (rows.length > 0) {
    const sumTotal = rows.reduce((a, r) => a + num(r.total), 0) || 1;
    return rows.map((r) => {
      const total = num(r.total);
      const maxPoints = r.maxPoints != null ? num(r.maxPoints) : total;
      const points = r.points != null ? num(r.points) : num(r.score);
      return {
        subject: String(r.subject),
        total,
        correct: num(r.score),
        points,
        maxPoints,
        percentage: num(r.percentage),
        // The session's time is split across subjects by how many questions each had
        seconds: (seconds * total) / sumTotal,
      };
    });
  }
  // Older sessions have no per-subject split: a single-subject session is that subject; otherwise
  // it only counts toward the overall numbers.
  const only = s.subjects?.length === 1 ? String(s.subjects[0]) : '';
  const total = num(s.totalQuestions);
  return [
    {
      subject: only,
      total,
      correct: num(s.questionsCorrect),
      points: num(s.questionsCorrect),
      maxPoints: total,
      percentage: num(s.percentage),
      seconds,
    },
  ];
}

function buildEntries(sessions: PerfSession[], filters: PerfFilters): Entry[] {
  const out: Entry[] = [];
  for (const s of sessions) {
    const examKey = s.examType ?? CUSTOM_EXAM;
    if (filters.examType && examKey !== filters.examType) continue;
    let units = sessionUnits(s);
    let score = num(s.percentage);
    if (filters.subject) {
      units = units.filter((u) => u.subject === filters.subject);
      if (units.length === 0) continue;
      score = mean(units.map((u) => u.percentage));
    }
    out.push({
      s,
      units,
      score,
      total: units.reduce((a, u) => a + u.total, 0),
      correct: units.reduce((a, u) => a + u.correct, 0),
      seconds: units.reduce((a, u) => a + u.seconds, 0),
      examKey,
    });
  }
  return out;
}

// ─── Aggregations ─────────────────────────────────────────────────────────────

interface SubjectAgg {
  subject: string;
  score: number;
  total: number;
  correct: number;
  seconds: number;
  sessions: number;
  best: number;
}

function aggregateSubjects(entries: Entry[]): Map<string, SubjectAgg> {
  const acc = new Map<
    string,
    { points: number; max: number; pcts: number[]; total: number; correct: number; seconds: number; best: number }
  >();
  for (const e of entries) {
    for (const u of e.units) {
      if (!u.subject) continue;
      const a = acc.get(u.subject) ?? { points: 0, max: 0, pcts: [], total: 0, correct: 0, seconds: 0, best: 0 };
      a.points += u.points;
      a.max += u.maxPoints;
      a.pcts.push(u.percentage);
      a.total += u.total;
      a.correct += u.correct;
      a.seconds += u.seconds;
      a.best = Math.max(a.best, u.percentage);
      acc.set(u.subject, a);
    }
  }
  const out = new Map<string, SubjectAgg>();
  for (const [subject, a] of acc) {
    out.set(subject, {
      subject,
      score: a.max > 0 ? round((a.points / a.max) * 100) : round(mean(a.pcts)),
      total: a.total,
      correct: a.correct,
      seconds: a.seconds,
      sessions: a.pcts.length,
      best: round(a.best),
    });
  }
  return out;
}

interface TopicAgg {
  subject: string;
  topic: string;
  score: number;
  total: number;
  correct: number;
}

function aggregateTopics(entries: Entry[]): Map<string, TopicAgg> {
  const acc = new Map<string, { subject: string; topic: string; points: number; max: number; total: number; correct: number }>();
  for (const e of entries) {
    const rows = e.s.topicBreakdown ?? [];
    if (rows.length === 0) continue;
    // A multi-subject paper doesn't record which subject each topic belongs to, so its topics have no subject.
    const single = e.s.subjects?.length === 1 ? String(e.s.subjects[0]) : '';
    for (const r of rows) {
      if (!r || !r.topic) continue;
      const key = `${single}::${r.topic}`;
      const a = acc.get(key) ?? { subject: single, topic: String(r.topic), points: 0, max: 0, total: 0, correct: 0 };
      const hasMarks = r.maxPoints != null && num(r.maxPoints) > 0;
      a.points += hasMarks ? num(r.points) : num(r.correct);
      a.max += hasMarks ? num(r.maxPoints) : num(r.total);
      a.total += num(r.total);
      a.correct += num(r.correct);
      acc.set(key, a);
    }
  }
  const out = new Map<string, TopicAgg>();
  for (const [key, a] of acc) {
    out.set(key, {
      subject: a.subject,
      topic: a.topic,
      score: a.max > 0 ? round((a.points / a.max) * 100) : 0,
      total: a.total,
      correct: a.correct,
    });
  }
  return out;
}

function topicEntries(entries: Entry[], filters: PerfFilters): Entry[] {
  if (!filters.subject) return entries;
  // Under a subject filter keep only sessions that were purely that subject.
  return entries.filter((e) => e.s.subjects?.length === 1 && String(e.s.subjects[0]) === filters.subject);
}

const avgScore = (entries: Entry[]): number => mean(entries.map((e) => e.score));

// ─── Trend buckets ────────────────────────────────────────────────────────────

export type Granularity = 'day' | 'week' | 'month';

export function granularityFor(days: number): Granularity {
  if (days <= 31) return 'day';
  if (days <= 120) return 'week';
  return 'month';
}

function bucketKey(d: Date, g: Granularity): string {
  if (g === 'day') return dayKey(d);
  if (g === 'month') return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - start.getUTCDay()); // week starts Sunday
  return dayKey(start);
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface PerformanceResult {
  filters: { days: number; examType: string | null; subject: string | null; granularity: Granularity };
  overall: {
    averageScore: number;
    totalExams: number;
    totalQuestions: number;
    correctAnswers: number;
    accuracyRate: number;
    totalTimeSpentMinutes: number;
    avgSecondsPerQuestion: number;
    bestScore: number | null;
    worstScore: number | null;
    improvement: number | null; // percentage points vs the previous window; null when there is nothing to compare
    previousAverageScore: number | null;
  };
  subjectPerformance: {
    subject: string;
    score: number;
    averageScore: number;
    masteryLevel: Mastery;
    questionsAttempted: number;
    correctAnswers: number;
    accuracy: number;
    timeSpent: number; // minutes
    sessions: number;
    bestScore: number;
    trend: number | null;
  }[];
  topicMastery: {
    subject: string;
    topic: string;
    score: number;
    masteryLevel: Mastery;
    questionsAttempted: number;
    correctAnswers: number;
    improvement: number | null;
  }[];
  weeklyTrend: { week: string; score: number; questionsAttempted: number; minutesStudied: number; sessions: number }[];
  examPerformance: {
    examType: string;
    examsTaken: number;
    bestScore: number;
    worstScore: number;
    averageScore: number;
    trend: number | null;
    lastAttemptAt: string;
    questions: number;
    correctAnswers: number;
    accuracy: number;
    timeSpent: number; // minutes
    practiceSessions: number;
    mockSessions: number;
    subjects: { subject: string; score: number; questions: number }[];
  }[];
  recentActivity: {
    id: string;
    date: string;
    examType: string;
    subject: string;
    subjects: string[];
    title: string | null;
    mode: string | null;
    score: number;
    timeSpent: number;
    questionsCorrect: number;
    totalQuestions: number;
  }[];
  breakdown: {
    byMode: { mode: string; sessions: number; averageScore: number; questions: number }[];
    byFormat: { format: string; sessions: number; averageScore: number; questions: number }[];
    byDifficulty: { difficulty: string; sessions: number; averageScore: number }[];
    scoreDistribution: { band: string; sessions: number }[];
  };
}

const BANDS: { band: string; min: number; max: number }[] = [
  { band: 'Below 40%', min: 0, max: 40 },
  { band: '40-49%', min: 40, max: 50 },
  { band: '50-59%', min: 50, max: 60 },
  { band: '60-69%', min: 60, max: 70 },
  { band: '70-79%', min: 70, max: 80 },
  { band: '80% and above', min: 80, max: Infinity },
];

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const i of items) {
    const k = key(i);
    const arr = m.get(k);
    if (arr) arr.push(i);
    else m.set(k, [i]);
  }
  return m;
}

/**
 * @param sessions completed sessions covering at least the current AND previous window
 * @param days     window length; ALL_TIME_DAYS (or more) means "everything" and has no previous window
 * @param now      injectable clock for tests
 */
export function buildPerformance(
  sessions: PerfSession[],
  days: number,
  filters: PerfFilters = {},
  now: Date = new Date(),
): PerformanceResult {
  const allTime = days >= ALL_TIME_DAYS;
  const windowMs = days * 24 * 60 * 60 * 1000;
  const start = now.getTime() - windowMs;
  const prevStart = start - windowMs;

  const current = sessions.filter((s) => s.createdAt.getTime() >= start && s.createdAt.getTime() <= now.getTime());
  const previous = allTime
    ? []
    : sessions.filter((s) => s.createdAt.getTime() >= prevStart && s.createdAt.getTime() < start);

  const entries = buildEntries(current, filters);
  const prevEntries = buildEntries(previous, filters);

  // ── Overall
  const totalQuestions = entries.reduce((a, e) => a + e.total, 0);
  const correct = entries.reduce((a, e) => a + e.correct, 0);
  const seconds = entries.reduce((a, e) => a + e.seconds, 0);
  const scores = entries.map((e) => e.score);
  const avg = entries.length ? round(mean(scores)) : 0;
  const prevAvg = prevEntries.length ? round(avgScore(prevEntries)) : null;
  const overall = {
    averageScore: avg,
    totalExams: entries.length,
    totalQuestions,
    correctAnswers: correct,
    accuracyRate: totalQuestions > 0 ? round((correct / totalQuestions) * 100) : 0,
    totalTimeSpentMinutes: round(seconds / 60),
    avgSecondsPerQuestion: totalQuestions > 0 ? round(seconds / totalQuestions) : 0,
    bestScore: scores.length ? round(Math.max(...scores)) : null,
    worstScore: scores.length ? round(Math.min(...scores)) : null,
    improvement: entries.length && prevAvg !== null ? avg - prevAvg : null,
    previousAverageScore: prevAvg,
  };

  // ── Subjects
  const subj = aggregateSubjects(entries);
  const prevSubj = aggregateSubjects(prevEntries);
  const subjectPerformance = [...subj.values()]
    .map((a) => ({
      subject: a.subject,
      score: a.score,
      averageScore: a.score,
      masteryLevel: scoreToMastery(a.score),
      questionsAttempted: a.total,
      correctAnswers: a.correct,
      accuracy: a.total > 0 ? round((a.correct / a.total) * 100) : 0,
      timeSpent: round(a.seconds / 60),
      sessions: a.sessions,
      bestScore: a.best,
      trend: prevSubj.has(a.subject) ? a.score - (prevSubj.get(a.subject) as SubjectAgg).score : null,
    }))
    .sort((a, b) => b.questionsAttempted - a.questionsAttempted);

  // ── Topics
  const topics = aggregateTopics(topicEntries(entries, filters));
  const prevTopics = aggregateTopics(topicEntries(prevEntries, filters));
  const topicMastery = [...topics.entries()]
    .map(([key, t]) => ({
      subject: t.subject,
      topic: t.topic,
      score: t.score,
      masteryLevel: scoreToMastery(t.score),
      questionsAttempted: t.total,
      correctAnswers: t.correct,
      improvement: prevTopics.has(key) ? t.score - (prevTopics.get(key) as TopicAgg).score : null,
    }))
    .sort((a, b) => a.score - b.score);

  // ── Trend
  const granularity = granularityFor(days);
  const buckets = groupBy(entries, (e) => bucketKey(e.s.createdAt, granularity));
  const weeklyTrend = [...buckets.entries()]
    .map(([week, es]) => ({
      week,
      score: round(avgScore(es)),
      questionsAttempted: es.reduce((a, e) => a + e.total, 0),
      minutesStudied: round(es.reduce((a, e) => a + e.seconds, 0) / 60),
      sessions: es.length,
    }))
    .sort((a, b) => a.week.localeCompare(b.week));

  // ── Exams
  const prevByExam = groupBy(prevEntries, (e) => e.examKey);
  const examPerformance = [...groupBy(entries, (e) => e.examKey).entries()]
    .map(([examType, es]) => {
      const exScores = es.map((e) => e.score);
      const q = es.reduce((a, e) => a + e.total, 0);
      const c = es.reduce((a, e) => a + e.correct, 0);
      const prev = prevByExam.get(examType);
      const exAvg = round(mean(exScores));
      const bySubject = aggregateSubjects(es);
      return {
        examType,
        examsTaken: es.length,
        bestScore: round(Math.max(...exScores)),
        worstScore: round(Math.min(...exScores)),
        averageScore: exAvg,
        trend: prev && prev.length ? exAvg - round(avgScore(prev)) : null,
        lastAttemptAt: new Date(Math.max(...es.map((e) => e.s.createdAt.getTime()))).toISOString(),
        questions: q,
        correctAnswers: c,
        accuracy: q > 0 ? round((c / q) * 100) : 0,
        timeSpent: round(es.reduce((a, e) => a + e.seconds, 0) / 60),
        practiceSessions: es.filter((e) => e.s.mode !== 'mock').length,
        mockSessions: es.filter((e) => e.s.mode === 'mock').length,
        subjects: [...bySubject.values()]
          .map((a) => ({ subject: a.subject, score: a.score, questions: a.total }))
          .sort((a, b) => b.questions - a.questions),
      };
    })
    .sort((a, b) => b.examsTaken - a.examsTaken);

  // ── Recent activity (newest first)
  const recentActivity = [...entries]
    .sort((a, b) => b.s.createdAt.getTime() - a.s.createdAt.getTime())
    .slice(0, 30)
    .map((e) => ({
      id: e.s.id,
      date: dayKey(e.s.createdAt),
      examType: e.examKey,
      subject: e.s.subjects?.[0] ? String(e.s.subjects[0]) : '',
      subjects: (e.s.subjects ?? []).map(String),
      title: e.s.sessionTitle,
      mode: e.s.mode,
      score: round(e.score),
      timeSpent: round(e.seconds / 60),
      questionsCorrect: e.correct,
      totalQuestions: e.total,
    }));

  // ── Breakdowns
  const summarise = (es: Entry[]) => ({
    sessions: es.length,
    averageScore: round(avgScore(es)),
    questions: es.reduce((a, e) => a + e.total, 0),
  });
  const breakdown = {
    byMode: [...groupBy(entries, (e) => e.s.mode ?? 'practice').entries()]
      .map(([mode, es]) => ({ mode, ...summarise(es) }))
      .sort((a, b) => b.sessions - a.sessions),
    byFormat: [...groupBy(entries, (e) => e.s.questionType ?? 'MCQ').entries()]
      .map(([format, es]) => ({ format, ...summarise(es) }))
      .sort((a, b) => b.sessions - a.sessions),
    byDifficulty: [...groupBy(entries.filter((e) => e.s.difficulty), (e) => String(e.s.difficulty)).entries()]
      .map(([difficulty, es]) => ({ difficulty, sessions: es.length, averageScore: round(avgScore(es)) }))
      .sort((a, b) => b.sessions - a.sessions),
    scoreDistribution: BANDS.map((b) => ({
      band: b.band,
      sessions: entries.filter((e) => e.score >= b.min && e.score < b.max).length,
    })),
  };

  return {
    filters: { days, examType: filters.examType ?? null, subject: filters.subject ?? null, granularity },
    overall,
    subjectPerformance,
    topicMastery,
    weeklyTrend,
    examPerformance,
    recentActivity,
    breakdown,
  };
}
