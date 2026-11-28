import { rankEntries } from '../logic/ranking';
import type { RankUpdate } from '../challenge.store';

/**
 * An in-memory stand-in for ChallengeStore, used by the specs. It reproduces the store's contracts —
 * above all the conditional-update semantics ("only the first caller wins") — so the services' rules can be
 * tested end to end without a database.
 */
export class FakeStore {
  challenges: any[] = [];
  cqs: any[] = [];
  entries: any[] = [];
  bank: any[] = [];
  users = new Map<string, any>();
  targets = new Map<string, string[]>();
  audienceIds: string[] = [];
  clock = { now: new Date('2026-03-01T08:00:00Z') };
  private seq = 0;

  private id(prefix: string) {
    return `${prefix}-${++this.seq}`;
  }

  // ── challenges
  getChallenge = async (id: string) => this.challenges.find((c) => c.id === id) ?? null;

  createChallenge = async (data: any) => {
    // Like the real table: title is NOT NULL, so an insert without one fails.
    if (!data.title) throw Object.assign(new Error('null value in column "title" violates not-null constraint'), { code: '23502' });
    const c = {
      id: this.id('ch'), description: null, cadence: 'one_off', examType: null, subject: null, status: 'draft', theme: 'emerald',
      registrationOpensAt: null, startsAt: null, endsAt: null, durationMinutes: 30, minTier: null, maxParticipants: null, audience: 'targeted',
      pointsPerCorrect: 1, penaltyPerWrong: 0, shuffleQuestions: true, shuffleOptions: true, leaderboardVisibility: 'live', prizes: [], prizeNote: null,
      recurrence: 'none', autoPick: null, questionCount: 0, participantCount: 0, submittedCount: 0, notified: {}, createdBy: null,
      nextOccurrenceId: null, previousOccurrenceId: null, publishedAt: null, finalizedAt: null, cancelledAt: null, cancelReason: null,
      createdAt: new Date(this.clock.now), updatedAt: new Date(this.clock.now), ...data,
    };
    this.challenges.push(c);
    return c;
  };

  saveChallenge = async (c: any) => c;

  deleteChallenge = async (id: string) => {
    this.cqs = this.cqs.filter((q) => q.challengeId !== id);
    this.challenges = this.challenges.filter((c) => c.id !== id);
  };

  listAdmin = async (o: any) => {
    const items = this.challenges.filter((c) => (!o.status || c.status === o.status) && (!o.q || c.title.toLowerCase().includes(o.q.toLowerCase())));
    return { items: items.slice((o.page - 1) * o.limit, o.page * o.limit), total: items.length };
  };

  listLive = async (now: Date) => this.challenges.filter((c) => ['scheduled', 'live'].includes(c.status) && c.startsAt <= now && c.endsAt > now);
  listUpcoming = async (now: Date) => this.challenges.filter((c) => c.status === 'scheduled' && c.startsAt > now);
  listCompleted = async (limit: number) => this.challenges.filter((c) => c.status === 'completed').slice(0, limit);
  listByIds = async (ids: string[]) => this.challenges.filter((c) => ids.includes(c.id));

  transition = async (id: string, from: string[], patch: any) => {
    const c = this.challenges.find((x) => x.id === id && from.includes(x.status));
    if (!c) return false;
    Object.assign(c, patch);
    return true;
  };

  dueToOpen = async (now: Date) => this.challenges.filter((c) => c.status === 'scheduled' && c.startsAt <= now);
  dueToClose = async (now: Date) => this.challenges.filter((c) => ['scheduled', 'live'].includes(c.status) && c.endsAt <= now);
  stuckFinalizing = async (before: Date) => this.challenges.filter((c) => c.status === 'finalizing' && c.updatedAt < before);
  scheduledBetween = async (from: Date, to: Date) => this.challenges.filter((c) => c.status === 'scheduled' && c.startsAt > from && c.startsAt <= to);
  liveEndingBefore = async (now: Date, to: Date) =>
    this.challenges.filter((c) => ['scheduled', 'live'].includes(c.status) && c.startsAt <= now && c.endsAt > now && c.endsAt <= to);

  claimNotified = async (id: string, flag: string) => {
    const c = this.challenges.find((x) => x.id === id)!;
    if (c.notified[flag]) return false;
    c.notified[flag] = true;
    return true;
  };

  claimNext = async (id: string, nextId: string) => {
    const c = this.challenges.find((x) => x.id === id)!;
    if (c.nextOccurrenceId) return false;
    c.nextOccurrenceId = nextId;
    return true;
  };

  reserveSeat = async (id: string) => {
    const c = this.challenges.find((x) => x.id === id)!;
    if (c.maxParticipants !== null && c.participantCount >= c.maxParticipants) return false;
    c.participantCount++;
    return true;
  };
  releaseSeat = async (id: string) => {
    const c = this.challenges.find((x) => x.id === id)!;
    c.participantCount = Math.max(0, c.participantCount - 1);
  };
  countSubmitted = async (id: string) => {
    this.challenges.find((x) => x.id === id)!.submittedCount++;
  };
  recountEntries = async (id: string) => {
    const c = this.challenges.find((x) => x.id === id)!;
    c.participantCount = this.entries.filter((e) => e.challengeId === id).length;
    c.submittedCount = this.entries.filter((e) => e.challengeId === id && e.status === 'submitted').length;
    return { participantCount: c.participantCount, submittedCount: c.submittedCount };
  };

  // ── questions
  getQuestions = async (cid: string) => this.cqs.filter((q) => q.challengeId === cid).sort((a, b) => a.position - b.position);
  addQuestions = async (rows: any[]) => {
    for (const r of rows) this.cqs.push({ id: this.id('cq'), ...r });
  };
  saveQuestion = async (q: any) => q;
  removeQuestion = async (cid: string, id: string) => {
    const before = this.cqs.length;
    this.cqs = this.cqs.filter((q) => !(q.id === id && q.challengeId === cid));
    return this.cqs.length < before;
  };
  setPositions = async (cid: string, ids: string[]) => {
    ids.forEach((id, i) => (this.cqs.find((q) => q.id === id && q.challengeId === cid)!.position = i + 1));
  };
  setQuestionCount = async (id: string, n: number) => {
    this.challenges.find((c) => c.id === id)!.questionCount = n;
  };
  searchBank = async (f: any, page: number, limit: number) => {
    const rows = this.bank.filter((q) => (!f.examType || q.examType === f.examType) && (!f.subject || q.subject === f.subject) && (!f.q || q.questionText.includes(f.q)));
    return {
      total: rows.length,
      items: rows.slice((page - 1) * limit, page * limit).map((q) => ({ id: q.id, questionText: q.questionText, examType: q.examType, subject: q.subject, year: q.year, difficulty: q.difficulty, topic: q.topic, hasImage: false })),
    };
  };
  pickRandom = async (f: any, exclude: string[], count: number) =>
    this.bank.filter((q) => !exclude.includes(q.id) && (!f.examType || q.examType === f.examType) && (!f.subjects?.length || f.subjects.includes(q.subject))).slice(0, count).map((q) => q.id);
  loadBankQuestions = async (ids: string[]) => this.bank.filter((q) => ids.includes(q.id));

  // ── entries
  getEntry = async (cid: string, uid: string) => this.entries.find((e) => e.challengeId === cid && e.userId === uid) ?? null;
  getEntryById = async (id: string) => this.entries.find((e) => e.id === id) ?? null;
  insertEntry = async (cid: string, uid: string) => {
    if (await this.getEntry(cid, uid)) throw Object.assign(new Error('duplicate'), { code: '23505' });
    const e = {
      id: this.id('en'), challengeId: cid, userId: uid, status: 'joined', startedAt: null, deadlineAt: null, submittedAt: null, score: 0, correctCount: 0,
      wrongCount: 0, unansweredCount: 0, timeTakenSec: null, rank: null, questionOrder: null, optionOrder: null, answers: {}, integrity: {}, prizeRank: null,
      prizeStatus: 'none', prizeNote: null, claimContact: null, disqualifyReason: null, createdAt: new Date(this.clock.now), updatedAt: new Date(this.clock.now),
    };
    this.entries.push(e);
    return e;
  };
  entriesForUser = async (uid: string) => this.entries.filter((e) => e.userId === uid);
  entriesForUserIn = async (uid: string, ids: string[]) => this.entries.filter((e) => e.userId === uid && ids.includes(e.challengeId));
  claimStart = async (id: string, patch: any) => {
    const e = this.entries.find((x) => x.id === id && x.status === 'joined');
    if (!e) return false;
    Object.assign(e, patch);
    return true;
  };
  saveAnswer = async (id: string, qid: string, key: string | null, graceMs: number) => {
    const e = this.entries.find((x) => x.id === id);
    if (!e || e.status !== 'in_progress' || !(e.deadlineAt.getTime() > this.clock.now.getTime() - graceMs)) return { ok: false, answered: 0 };
    if (key === null) delete e.answers[qid];
    else e.answers = { ...e.answers, [qid]: key };
    return { ok: true, answered: Object.keys(e.answers).length };
  };
  saveBlur = async (id: string, blur: number) => {
    const e = this.entries.find((x) => x.id === id && x.status === 'in_progress');
    if (e) e.integrity = { blur: Math.max(e.integrity.blur ?? 0, blur) };
  };
  claimSubmit = async (id: string, patch: any) => {
    const e = this.entries.find((x) => x.id === id && x.status === 'in_progress');
    if (!e) return false;
    Object.assign(e, patch);
    return true;
  };
  private asRank = (e: any) => ({ entryId: e.id, score: e.score, timeTakenSec: e.timeTakenSec ?? 0, submittedAt: e.submittedAt });
  submittedBestFirst = async (cid: string, limit?: number) => {
    const subs = this.entries.filter((e) => e.challengeId === cid && e.status === 'submitted');
    const order = rankEntries(subs.map(this.asRank)).map((r) => r.entryId);
    const sorted = order.map((id) => subs.find((e) => e.id === id)!);
    return limit ? sorted.slice(0, limit) : sorted;
  };
  countBetter = async (cid: string, me: any) => {
    const subs = this.entries.filter((e) => e.challengeId === cid && e.status === 'submitted');
    const ranked = rankEntries([...subs.map(this.asRank), { entryId: me.id, score: me.score, timeTakenSec: me.timeTakenSec, submittedAt: me.submittedAt }].filter((v, i, a) => a.findIndex((x) => x.entryId === v.entryId) === i));
    return ranked.findIndex((r) => r.entryId === me.id);
  };
  entriesInProgress = async (cid: string) => this.entries.filter((e) => e.challengeId === cid && e.status === 'in_progress');
  expiredInProgress = async (before: Date, limit: number) => this.entries.filter((e) => e.status === 'in_progress' && e.deadlineAt < before).slice(0, limit);
  applyRanks = async (cid: string, updates: RankUpdate[]) => {
    for (const e of this.entries.filter((x) => x.challengeId === cid && x.status !== 'submitted')) {
      e.rank = null;
      e.prizeRank = null;
      if (e.prizeStatus === 'pending') e.prizeStatus = 'forfeited';
    }
    for (const u of updates) {
      const e = this.entries.find((x) => x.id === u.entryId)!;
      e.rank = u.rank;
      e.prizeStatus = e.prizeStatus === 'paid' && u.prizeRank !== null ? 'paid' : u.prizeStatus;
      e.prizeRank = u.prizeRank;
    }
  };
  listParticipants = async (cid: string, page: number, limit: number) => {
    const rows = this.entries.filter((e) => e.challengeId === cid);
    return { items: rows.slice((page - 1) * limit, page * limit), total: rows.length };
  };
  entriesForAnalytics = async (cid: string) => this.entries.filter((e) => e.challengeId === cid && e.status === 'submitted');
  saveEntry = async (e: any) => e;
  recentWinners = async (limit: number) =>
    this.entries
      .filter((e) => e.rank && e.rank <= 3 && e.status === 'submitted')
      .map((e) => ({ entry: e, challenge: this.challenges.find((c) => c.id === e.challengeId && c.status === 'completed') }))
      .filter((r) => r.challenge)
      .slice(0, limit);

  // ── people
  getUsers = async (ids: string[]) => new Map(ids.filter((i) => this.users.has(i)).map((i) => [i, this.users.get(i)]));
  examTargetsOf = async (uid: string) => this.targets.get(uid) ?? [];
  audience = async () => this.audienceIds;
  entrantIds = async (cid: string, statuses: string[]) => this.entries.filter((e) => e.challengeId === cid && statuses.includes(e.status)).map((e) => e.userId);
}
