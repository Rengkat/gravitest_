import { ChallengeInputError } from './challenge.types';
import { ChallengesService } from './challenges.service';
import { ChallengesAdminService } from './challenges-admin.service';
import { ChallengeLifecycleService } from './challenge-lifecycle.service';
import { ChallengeNotifier } from './challenge-notifier.service';
import { ChallengeQuestionsService } from './challenge-questions.service';
import { FakeStore } from './testing/fake-store';

const HOUR = 3_600_000;
const at = (iso: string) => new Date(iso);
const errOf = async (p: Promise<unknown>): Promise<any> => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('expected a rejection');
};
const codeOf = async (p: Promise<unknown>) => (await errOf(p)).response?.code;

const NAMES = ['Ada Obi', 'Bayo Lawal', 'Chika Eze', 'Dayo Bello', 'Emeka Okafor', 'Funmi Ade'];

function world() {
  const store = new FakeStore();
  const sent: any[] = [];
  const alerts: any[] = [];
  const notifications = {
    broadcast: jest.fn(async (dto: any) => {
      sent.push(dto);
      return { sent: dto.userIds.length };
    }),
    notifyAdmins: jest.fn(async (p: any) => {
      alerts.push(p);
    }),
  };
  const tiers: Record<string, string> = {};
  const entitlements = { resolveTier: jest.fn(async (u: string) => tiers[u] ?? 'free') };
  const notifier = new ChallengeNotifier(notifications as any, store as any);
  const questions = new ChallengeQuestionsService(store as any);
  const students = new ChallengesService(store as any, entitlements as any);
  const lifecycle = new ChallengeLifecycleService(store as any, students, notifier, questions);
  const admin = new ChallengesAdminService(store as any, questions, lifecycle, notifier);
  for (const s of [students, admin, lifecycle]) (s as any).now = () => new Date(store.clock.now);

  // 12 gradable multiple-choice questions; the correct option rotates A, B, C, D…
  for (let i = 0; i < 12; i++) {
    store.bank.push({
      id: `bq-${i + 1}`,
      questionText: `Question ${i + 1}: what is ${i} + ${i}?`,
      examType: 'neco',
      subject: 'mathematics',
      topic: 'Algebra',
      difficulty: 'medium',
      year: 2020,
      type: 'mcq',
      options: ['A', 'B', 'C', 'D'].map((label, o) => ({ label, text: `Option ${label} of ${i + 1}`, order: o })),
      answer: { correctLabel: 'ABCD'[i % 4] },
      explanations: [{ text: `Because ${i} + ${i} = ${2 * i}.` }],
    });
  }
  NAMES.forEach((n, i) => store.users.set(`u${i + 1}`, { id: `u${i + 1}`, firstName: n.split(' ')[0], lastName: n.split(' ')[1], email: `u${i + 1}@x.test`, avatarUrl: null }));
  store.audienceIds = NAMES.map((_, i) => `u${i + 1}`);
  return { store, sent, alerts, notifications, tiers, entitlements, students, admin, lifecycle, notifier };
}
type World = ReturnType<typeof world>;

/** Start 1h from "now", end 3h from now; 30-minute timer; prizes for 1st and 2nd. */
async function publish(w: World, over: Record<string, unknown> = {}, questionCount = 10) {
  const now = w.store.clock.now.getTime();
  const c = await w.admin.create(
    {
      title: 'NECO Maths Challenge',
      examType: 'neco',
      subject: 'mathematics',
      startsAt: new Date(now + HOUR).toISOString(),
      endsAt: new Date(now + 3 * HOUR).toISOString(),
      durationMinutes: 30,
      prizes: [
        { rank: 1, title: '₦50,000 cash', amountNaira: 50000 },
        { rank: 2, title: '₦20,000 cash', amountNaira: 20000 },
      ],
      ...over,
    } as any,
    'admin-1',
  );
  await w.admin.addQuestions(c.id, w.store.bank.slice(0, questionCount).map((q) => q.id));
  await w.admin.publish(c.id);
  return c.id as string;
}

const goLive = (w: World) => (w.store.clock.now = new Date(w.store.clock.now.getTime() + HOUR + 60_000));

/** Takes the attempt and answers the first `correct` questions rightly and the rest wrongly. */
async function takeAttempt(w: World, userId: string, challengeId: string, correct: number, opts: { answerAll?: boolean } = {}) {
  const view = await w.students.start(userId, challengeId);
  for (let i = 0; i < view.questions.length; i++) {
    const q = view.questions[i];
    const right = w.store.cqs.find((c) => c.id === q.id).snapshot.correctLabel;
    if (i < correct) await w.students.saveAnswer(userId, challengeId, { questionId: q.id, key: right });
    else if (opts.answerAll !== false) await w.students.saveAnswer(userId, challengeId, { questionId: q.id, key: q.options.find((o: any) => o.key !== right)!.key });
  }
  return view;
}

describe('building and publishing', () => {
  it('creates a draft from just a title, in a single insert (the title column cannot be empty)', async () => {
    const w = world();
    const c = await w.admin.create({ title: '  Monthly Maths  ' } as any, 'adm');
    expect(c.title).toBe('Monthly Maths');
    expect(c.status).toBe('draft');
    expect(w.store.challenges).toHaveLength(1);
  });

  it('refuses a blank title with a clear message rather than a database error', async () => {
    const w = world();
    expect((await errOf(w.admin.create({ title: '   ' } as any, 'adm'))).message).toContain('needs a title');
    expect((await errOf(w.admin.create({} as any, 'adm'))).message).toContain('needs a title');
    expect(w.store.challenges).toHaveLength(0);
  });

  it('refuses to publish until it is complete, and says exactly what is missing', async () => {
    const w = world();
    const c = await w.admin.create({ title: 'Half-built' } as any, 'adm');
    const msg = (await errOf(w.admin.publish(c.id))).message as string;
    expect(msg).toContain('Set when it starts');
    expect(msg).toContain('at least 3 questions');
  });

  it('rejects a start in the past, a window shorter than the timer, and registration opening after the start', async () => {
    const w = world();
    const now = w.store.clock.now.getTime();
    const mk = async (over: object) => {
      const c = await w.admin.create({ title: 'T', durationMinutes: 30, ...over } as any, 'adm');
      await w.admin.addQuestions(c.id, ['bq-1', 'bq-2', 'bq-3']);
      return (await errOf(w.admin.publish(c.id))).message as string;
    };
    expect(await mk({ startsAt: new Date(now - HOUR).toISOString(), endsAt: new Date(now + HOUR).toISOString() })).toContain('at least a minute from now');
    expect(await mk({ startsAt: new Date(now + HOUR).toISOString(), endsAt: new Date(now + HOUR + 10 * 60_000).toISOString() })).toContain('shorter than the 30-minute timer');
    expect(await mk({ registrationOpensAt: new Date(now + 5 * HOUR).toISOString(), startsAt: new Date(now + HOUR).toISOString(), endsAt: new Date(now + 3 * HOUR).toISOString() })).toContain('Registration must open before the start');
  });

  it('publishes: freezes the questions, schedules it, and announces it once to the right students', async () => {
    const w = world();
    const id = await publish(w);
    const c = await w.store.getChallenge(id);
    expect(c.status).toBe('scheduled');
    expect(c.questionCount).toBe(10);
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].title).toContain('NECO Maths Challenge');
    expect(w.sent[0].body).toContain('₦70,000');
    expect(w.sent[0].userIds).toHaveLength(6);
    expect(w.sent[0].actionUrl).toBe(`/dashboard/challenges/${id}`);
    expect((await errOf(w.admin.publish(id))).message).toContain('already published');
    expect(w.sent).toHaveLength(1);
  });

  it('shows students the question as it was when published, even if the bank is edited afterwards', async () => {
    const w = world();
    const id = await publish(w);
    w.store.bank[0].questionText = 'EDITED AFTER PUBLISH';
    w.store.bank[0].answer.correctLabel = 'D';
    goLive(w);
    const view = await w.students.start('u1', id);
    expect(JSON.stringify(view)).not.toContain('EDITED AFTER PUBLISH');
  });

  it('only allows questions that can be graded', async () => {
    const w = world();
    w.store.bank.push({ id: 'bad-1', questionText: 'No valid answer', options: [{ label: 'A', text: 'x', order: 0 }, { label: 'B', text: 'y', order: 1 }], answer: { correctLabel: 'Z' }, explanations: [] });
    w.store.bank.push({ id: 'bad-2', questionText: 'One option', options: [{ label: 'A', text: 'x', order: 0 }], answer: { correctLabel: 'A' }, explanations: [] });
    const c = await w.admin.create({ title: 'T' } as any, 'adm');
    expect((await errOf(w.admin.addQuestions(c.id, ['bad-1']))).message).toContain('cannot be graded');
    expect((await errOf(w.admin.addQuestions(c.id, ['bad-2']))).message).toContain('at least two options');
    expect((await errOf(w.admin.addQuestions(c.id, ['does-not-exist']))).message).toContain('not found in the question bank');
  });

  it('skips questions already in the challenge and keeps positions in order', async () => {
    const w = world();
    const c = await w.admin.create({ title: 'T' } as any, 'adm');
    expect(await w.admin.addQuestions(c.id, ['bq-1', 'bq-2'])).toEqual({ added: 2, skipped: 0 });
    expect(await w.admin.addQuestions(c.id, ['bq-2', 'bq-3'])).toEqual({ added: 1, skipped: 1 });
    expect((await w.store.getQuestions(c.id)).map((q: any) => q.position)).toEqual([1, 2, 3]);
  });

  it('auto-pick previews without changing anything, then applies, never repeating a question', async () => {
    const w = world();
    const c = await w.admin.create({ title: 'T' } as any, 'adm');
    await w.admin.addQuestions(c.id, ['bq-1', 'bq-2']);
    const preview = await w.admin.autoPick(c.id, { examType: 'neco', count: 4 }, false);
    expect(preview.found).toBe(4);
    expect((await w.store.getQuestions(c.id)).length).toBe(2);
    await w.admin.autoPick(c.id, { examType: 'neco', count: 4 }, true);
    const ids = (await w.store.getQuestions(c.id)).map((q: any) => q.questionId);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
  });

  it('locks what affects fairness once published, but still lets the admin fix the wording and extend the window', async () => {
    const w = world();
    const id = await publish(w);
    expect((await errOf(w.admin.update(id, { durationMinutes: 5 } as any))).message).toContain('durationMinutes');
    expect((await errOf(w.admin.update(id, { penaltyPerWrong: 5 } as any))).message).toContain('penaltyPerWrong');
    expect((await errOf(w.admin.addQuestions(id, ['bq-11']))).message).toContain('already published');
    await w.admin.update(id, { title: 'NECO Maths Challenge 2026', prizeNote: 'Winners are paid within 7 days.' } as any);
    const later = new Date(w.store.clock.now.getTime() + 6 * HOUR).toISOString();
    await w.admin.update(id, { endsAt: later } as any);
    expect((await w.store.getChallenge(id)).endsAt).toEqual(new Date(later));
  });

  it('does not let the participant limit drop below the number already joined', async () => {
    const w = world();
    const id = await publish(w);
    await w.students.join('u1', id);
    await w.students.join('u2', id);
    expect((await errOf(w.admin.update(id, { maxParticipants: 2 } as any).then(() => w.admin.update(id, { maxParticipants: 1 } as any)))).message).toBeTruthy();
  });

  it('deletes drafts only, and clones with the questions', async () => {
    const w = world();
    const id = await publish(w);
    expect((await errOf(w.admin.remove(id))).message).toContain('Only drafts');
    const copy = await w.admin.clone(id, 'adm');
    expect(copy.status).toBe('draft');
    expect(copy.title).toBe('NECO Maths Challenge (copy)');
    expect(copy.questionCount).toBe(10);
    expect(await w.admin.remove(copy.id)).toEqual({ deleted: true });
  });
});

describe('joining', () => {
  it('lets students see it but not attempt it before it starts', async () => {
    const w = world();
    const id = await publish(w);
    expect(await codeOf(w.students.start('u1', id))).toBe('not_live');
    const d = await w.students.get('u1', id);
    expect(d.phase).toBe('registration');
    expect(d.canJoin).toEqual({ ok: true });
  });

  it('keeps drafts invisible', async () => {
    const w = world();
    const c = await w.admin.create({ title: 'Secret' } as any, 'adm');
    expect((await errOf(w.students.get('u1', c.id))).message).toContain('not found');
    expect((await w.students.list('u1', 'live')).items).toHaveLength(0);
  });

  it('is idempotent: joining twice never takes two seats', async () => {
    const w = world();
    const id = await publish(w);
    await w.students.join('u1', id);
    await w.students.join('u1', id);
    expect((await w.store.getChallenge(id)).participantCount).toBe(1);
  });

  it('enforces a participant cap even when students join at the same moment', async () => {
    const w = world();
    const id = await publish(w, { maxParticipants: 3 });
    const results = await Promise.allSettled(['u1', 'u2', 'u3', 'u4', 'u5'].map((u) => w.students.join(u, id)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect((await w.store.getChallenge(id)).participantCount).toBe(3);
    const failed = results.find((r) => r.status === 'rejected') as any;
    expect(failed.reason.response.code).toBe('challenge_full');
  });

  it('asks for an upgrade when the challenge needs a higher plan, and lets a qualifying plan in', async () => {
    const w = world();
    const id = await publish(w, { minTier: 'standard' });
    const err = await errOf(w.students.join('u1', id));
    expect(err.response.code).toBe('tier_required');
    expect(err.response.minTier).toBe('standard');
    expect((await w.students.get('u1', id)).canJoin).toEqual(expect.objectContaining({ ok: false, reason: 'tier', minTier: 'standard' }));
    w.tiers.u2 = 'premium';
    expect((await w.students.join('u2', id)).status).toBe('joined');
  });

  it('closes registration at the end', async () => {
    const w = world();
    const id = await publish(w);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 4 * HOUR);
    expect(await codeOf(w.students.join('u1', id))).toBe('ended');
  });

  it('respects a later registration opening', async () => {
    const w = world();
    const now = w.store.clock.now.getTime();
    const id = await publish(w, { registrationOpensAt: new Date(now + 30 * 60_000).toISOString() });
    expect(await codeOf(w.students.join('u1', id))).toBe('not_open');
    w.store.clock.now = new Date(now + 40 * 60_000);
    expect((await w.students.join('u1', id)).status).toBe('joined');
  });
});

describe('taking the challenge', () => {
  it('never sends answers to the student, and gives each student their own order', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    const a = await w.students.start('u1', id);
    const b = await w.students.start('u2', id);
    const text = JSON.stringify(a);
    for (const secret of ['correctLabel', 'correctKey', 'isCorrect', 'Because', 'explanation']) expect(text).not.toContain(secret);
    expect(a.questions).toHaveLength(10);
    expect(a.questions.map((q: any) => q.id)).not.toEqual(b.questions.map((q: any) => q.id));
    expect(a.questions[0].options).toHaveLength(4);
  });

  it('starting again — refresh, double-tap, another phone — returns the SAME attempt and never resets the clock', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    const first = await w.students.start('u1', id);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 10 * 60_000);
    const again = await w.students.start('u1', id);
    expect(again.deadlineAt).toEqual(first.deadlineAt);
    expect(again.startedAt).toEqual(first.startedAt);
    expect(again.questions.map((q: any) => q.id)).toEqual(first.questions.map((q: any) => q.id));
    expect(again.questions[0].options.map((o: any) => o.key)).toEqual(first.questions[0].options.map((o: any) => o.key));
  });

  it('starts the timer when THEY start, but never past the challenge\'s closing time', async () => {
    const w = world();
    const id = await publish(w);
    const start = new Date(w.store.clock.now.getTime() + HOUR + 5 * 60_000);
    w.store.clock.now = start;
    const early = await w.students.start('u1', id);
    expect(early.deadlineAt).toEqual(new Date(start.getTime() + 30 * 60_000));
    // 10 minutes before the challenge closes, a late starter gets 10 minutes, not 30.
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 2 * HOUR - 15 * 60_000);
    const late = await w.students.start('u2', id);
    expect(late.deadlineAt).toEqual(new Date(start.getTime() + 2 * HOUR - 5 * 60_000 + 0)); // the window's end (11:00 = start-1h5m + 3h)
  });

  it('joins and starts in one step for a student who had not joined', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await w.students.start('u1', id);
    expect((await w.store.getChallenge(id)).participantCount).toBe(1);
  });

  it('saves answers, lets them be changed or cleared, and rejects bogus ones', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    const v = await w.students.start('u1', id);
    const q = v.questions[0];
    expect(await w.students.saveAnswer('u1', id, { questionId: q.id, key: q.options[0].key })).toEqual({ saved: true, answered: 1 });
    expect((await w.students.saveAnswer('u1', id, { questionId: q.id, key: q.options[1].key })).answered).toBe(1);
    expect((await w.students.saveAnswer('u1', id, { questionId: q.id, key: null })).answered).toBe(0);
    expect(await codeOf(w.students.saveAnswer('u1', id, { questionId: 'not-a-question', key: 'A' }))).toBe('invalid_question');
    expect(await codeOf(w.students.saveAnswer('u1', id, { questionId: q.id, key: 'Z' }))).toBe('invalid_option');
    expect(await codeOf(w.students.saveAnswer('u3', id, { questionId: q.id, key: 'A' }))).toBe('not_joined');
  });

  it('stops accepting answers once the timer has run out (with a short network grace)', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    const v = await w.students.start('u1', id);
    const q = v.questions[0];
    w.store.clock.now = new Date(v.deadlineAt!.getTime() + 3_000); // inside the 5s grace
    expect((await w.students.saveAnswer('u1', id, { questionId: q.id, key: q.options[0].key })).saved).toBe(true);
    w.store.clock.now = new Date(v.deadlineAt!.getTime() + 10_000);
    expect(await codeOf(w.students.saveAnswer('u1', id, { questionId: q.id, key: q.options[1].key }))).toBe('time_up');
  });

  it('records focus loss as a soft signal for the admin', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await w.students.start('u1', id);
    await w.students.reportFocusLoss('u1', id, 3);
    await w.students.reportFocusLoss('u1', id, 1); // a lower report never lowers the count
    expect(w.store.entries[0].integrity.blur).toBe(3);
  });

  it('grades on submit: right, wrong and skipped, with the challenge\'s marking', async () => {
    const w = world();
    const id = await publish(w, { pointsPerCorrect: 2, penaltyPerWrong: 0.5 });
    goLive(w);
    const v = await takeAttempt(w, 'u1', id, 6, { answerAll: false }); // 6 right, 4 skipped
    const r = await w.students.submit('u1', id);
    expect(r.status).toBe('submitted');
    expect(r.correct).toBe(6);
    expect(r.wrong).toBe(0);
    expect(r.unanswered).toBe(4);
    expect(r.score).toBe(12);
    expect(r.maxScore).toBe(20);
    expect(v.questions).toHaveLength(10);
  });

  it('applies negative marking to wrong answers and floors at zero', async () => {
    const w = world();
    const id = await publish(w, { penaltyPerWrong: 1 });
    goLive(w);
    await takeAttempt(w, 'u1', id, 0); // everything wrong
    expect((await w.students.submit('u1', id)).score).toBe(0);
  });

  it('submitting twice gives the same result and counts once', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await takeAttempt(w, 'u1', id, 5);
    const a = await w.students.submit('u1', id);
    const b = await w.students.submit('u1', id);
    expect(b.score).toBe(a.score);
    expect((await w.store.getChallenge(id)).submittedCount).toBe(1);
  });

  it('cannot attempt again after submitting, and cannot submit without starting', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await w.students.join('u2', id);
    expect(await codeOf(w.students.submit('u2', id))).toBe('not_started');
    await takeAttempt(w, 'u1', id, 3);
    await w.students.submit('u1', id);
    expect(await codeOf(w.students.start('u1', id))).toBe('already_submitted');
  });

  it('measures time taken from the student\'s start, capped at their allowed time', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await takeAttempt(w, 'u1', id, 4);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 12 * 60_000);
    expect((await w.students.submit('u1', id)).timeTakenSec).toBe(12 * 60);

    await takeAttempt(w, 'u2', id, 4);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 45 * 60_000); // submits long after the 30-minute timer
    expect((await w.students.submit('u2', id)).timeTakenSec).toBe(30 * 60);
  });

  it('keeps the correct answers secret until the challenge is over', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await takeAttempt(w, 'u1', id, 5);
    const r = await w.students.submit('u1', id);
    expect(r.reviewAvailable).toBe(false);
    expect(r.review).toBeNull();
    expect(JSON.stringify(r)).not.toContain('correctKey');
  });
});

describe('the leaderboard', () => {
  async function liveWith(visibility: 'live' | 'after_close') {
    const w = world();
    const id = await publish(w, { leaderboardVisibility: visibility });
    goLive(w);
    return { w, id };
  }

  it('shows a live leaderboard best-first, breaking score ties by speed, with first names and a last initial only', async () => {
    const { w, id } = await liveWith('live');
    await takeAttempt(w, 'u1', id, 7);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 20 * 60_000);
    await w.students.submit('u1', id); // 7 right, 20 min
    await takeAttempt(w, 'u2', id, 7);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 5 * 60_000);
    await w.students.submit('u2', id); // 7 right, 5 min — faster
    await takeAttempt(w, 'u3', id, 9);
    await w.students.submit('u3', id); // 9 right

    const lb = await w.students.leaderboard('u1', id);
    expect(lb.hidden).toBe(false);
    expect(lb.final).toBe(false);
    expect(lb.entries.map((e: any) => e.name)).toEqual(['Chika E.', 'Bayo L.', 'Ada O.']);
    expect(lb.entries.map((e: any) => e.rank)).toEqual([1, 2, 3]);
    expect(lb.entries[2].isMe).toBe(true);
    expect(lb.me).toEqual(expect.objectContaining({ rank: 3, score: 7 }));
    expect(JSON.stringify(lb)).not.toContain('Obi');
  });

  it('keeps standings hidden until the end when the admin chose a surprise', async () => {
    const { w, id } = await liveWith('after_close');
    await takeAttempt(w, 'u1', id, 5);
    const r = await w.students.submit('u1', id);
    expect(r.rank).toBeNull();
    expect(await w.students.leaderboard('u1', id)).toEqual({ hidden: true, final: false, total: 0, entries: [], me: null });
  });
});

describe('closing: ranking, prizes and notifications', () => {
  async function finishedChallenge() {
    const w = world();
    const id = await publish(w);
    goLive(w);
    // u1: 9 right, u2: 7 right (fast), u3: 7 right (slow), u4: 3 right, u5: starts but never submits (4 right saved)
    await takeAttempt(w, 'u1', id, 9);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 10 * 60_000);
    await w.students.submit('u1', id);
    await takeAttempt(w, 'u2', id, 7);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 4 * 60_000);
    await w.students.submit('u2', id);
    await takeAttempt(w, 'u3', id, 7);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 9 * 60_000);
    await w.students.submit('u3', id);
    await takeAttempt(w, 'u4', id, 3);
    await w.students.submit('u4', id);
    await takeAttempt(w, 'u5', id, 4, { answerAll: false });
    await w.students.join('u6', id); // joined, never started
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 3 * HOUR); // far past the closing time
    await w.lifecycle.runOnce(new Date(w.store.clock.now));
    return { w, id };
  }

  it('opens a scheduled challenge at its start time and tells the people who joined — once', async () => {
    const w = world();
    const id = await publish(w);
    await w.students.join('u1', id);
    await w.students.join('u2', id);
    w.sent.length = 0;
    goLive(w);
    await w.lifecycle.runOnce(new Date(w.store.clock.now));
    expect((await w.store.getChallenge(id)).status).toBe('live');
    expect(w.sent.filter((s) => s.title.includes("It's live"))).toHaveLength(1);
    expect(w.sent[0].userIds).toEqual(['u1', 'u2']);
    await w.lifecycle.runOnce(new Date(w.store.clock.now));
    expect(w.sent.filter((s) => s.title.includes("It's live"))).toHaveLength(1);
  });

  it('auto-submits an abandoned attempt once its timer has run out, grading what was saved', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await takeAttempt(w, 'u1', id, 6, { answerAll: false });
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 31 * 60_000); // timer (30m) + grace passed; challenge still running
    await w.lifecycle.runOnce(new Date(w.store.clock.now));
    const e = w.store.entries[0];
    expect(e.status).toBe('submitted');
    expect(e.correctCount).toBe(6);
    expect(e.timeTakenSec).toBe(30 * 60);
    expect((await w.store.getChallenge(id)).status).toBe('live');
  });

  it('completes the challenge: grades stragglers, ranks everyone uniquely, and assigns prizes to the top places', async () => {
    const { w, id } = await finishedChallenge();
    const c = await w.store.getChallenge(id);
    expect(c.status).toBe('completed');
    expect(c.finalizedAt).toBeTruthy();
    expect(c.participantCount).toBe(6);
    expect(c.submittedCount).toBe(5); // u6 never started

    const byUser = (u: string) => w.store.entries.find((e) => e.userId === u);
    expect(['u1', 'u2', 'u3', 'u5', 'u4'].map((u) => byUser(u).rank)).toEqual([1, 2, 3, 4, 5]); // u2 beats u3 on time; u5 (4 right) beats u4 (3 right)
    expect(byUser('u5').status).toBe('submitted'); // auto-submitted
    expect(byUser('u6').rank).toBeNull();
    expect(byUser('u1')).toEqual(expect.objectContaining({ prizeRank: 1, prizeStatus: 'pending' }));
    expect(byUser('u2')).toEqual(expect.objectContaining({ prizeRank: 2, prizeStatus: 'pending' }));
    expect(byUser('u3')).toEqual(expect.objectContaining({ prizeRank: null, prizeStatus: 'none' }));
  });

  it('tells each winner personally, everyone else collectively, and the admin what to pay out — once', async () => {
    const { w, id } = await finishedChallenge();
    const winners = w.sent.filter((s) => s.title.includes('You placed'));
    expect(winners).toHaveLength(2);
    expect(winners[0].userIds).toEqual(['u1']);
    expect(winners[0].title).toContain('#1');
    expect(winners[0].body).toContain('₦50,000 cash');
    const rest = w.sent.find((s) => s.title.includes('Results are out'));
    expect(rest.userIds.sort()).toEqual(['u3', 'u4', 'u5']);
    expect(w.alerts).toHaveLength(1);
    expect(w.alerts[0].context.body).toContain('2 winners');
    await w.lifecycle.finalize(id); // already completed: a no-op
    await w.lifecycle.runOnce(new Date(w.store.clock.now));
    expect(w.sent.filter((s) => s.title.includes('You placed'))).toHaveLength(2);
    expect(w.alerts).toHaveLength(1);
  });

  it('reveals the full answer review and final rank once the challenge is complete', async () => {
    const { w, id } = await finishedChallenge();
    const r = await w.students.result('u1', id);
    expect(r.isFinalRank).toBe(true);
    expect(r.rank).toBe(1);
    expect(r.totalSubmitted).toBe(5);
    expect(r.topPercent).toBe(20);
    expect(r.prize!.title).toBe('₦50,000 cash');
    expect(r.reviewAvailable).toBe(true);
    expect(r.review).toHaveLength(10);
    expect(r.review![0]).toEqual(expect.objectContaining({ correctKey: expect.any(String), explanation: expect.stringContaining('Because') }));
    expect(r.review!.filter((q: any) => q.isCorrect)).toHaveLength(9);
  });

  it('shows the final leaderboard and puts podium finishers in the hall of fame', async () => {
    const { w, id } = await finishedChallenge();
    const lb = await w.students.leaderboard('u3', id);
    expect(lb.final).toBe(true);
    expect(lb.entries.map((e: any) => e.name)).toEqual(['Ada O.', 'Bayo L.', 'Chika E.', 'Emeka O.', 'Dayo B.']);
    expect(lb.entries[0].prizeRank).toBe(1);
    const hall = await w.students.hallOfFame();
    expect(hall.map((h: any) => `${h.rank}:${h.name}`)).toEqual(['1:Ada O.', '2:Bayo L.', '3:Chika E.']);
    expect(hall[0].prize).toBe('₦50,000 cash');
  });

  it('lets only prize winners leave their contact for the prize', async () => {
    const { w, id } = await finishedChallenge();
    expect(await codeOf(w.students.setClaimContact('u3', id, '08031234567'))).toBe('not_a_winner');
    expect(await w.students.setClaimContact('u1', id, ' 08031234567 ')).toEqual({ claimContact: '08031234567' });
  });

  it('removes a disqualified winner, moves everyone up, and hands the prize to the next student', async () => {
    const { w, id } = await finishedChallenge();
    const winner = w.store.entries.find((e) => e.userId === 'u1');
    await w.admin.disqualify(id, winner.id, 'Used another device');
    const byUser = (u: string) => w.store.entries.find((e) => e.userId === u);
    expect(byUser('u1')).toEqual(expect.objectContaining({ status: 'disqualified', rank: null, prizeRank: null, prizeStatus: 'forfeited' }));
    expect(byUser('u2')).toEqual(expect.objectContaining({ rank: 1, prizeRank: 1, prizeStatus: 'pending' }));
    expect(byUser('u3')).toEqual(expect.objectContaining({ rank: 2, prizeRank: 2, prizeStatus: 'pending' }));
    expect((await w.store.getChallenge(id)).submittedCount).toBe(4);
  });

  it('never downgrades a prize that was already paid when results are re-ranked', async () => {
    const { w, id } = await finishedChallenge();
    const u2 = w.store.entries.find((e) => e.userId === 'u2');
    await w.admin.setPrizeStatus(id, u2.id, 'paid', 'Bank transfer, ref 4471');
    await w.lifecycle.rerank(id);
    expect(u2.prizeStatus).toBe('paid');
    expect(u2.prizeNote).toBe('Bank transfer, ref 4471');
    const u3 = w.store.entries.find((e) => e.userId === 'u3');
    expect((await errOf(w.admin.setPrizeStatus(id, u3.id, 'paid'))).message).toContain('no prize');
  });

  it('ends a live challenge early on request', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await takeAttempt(w, 'u1', id, 5);
    await w.lifecycle.runOnce(new Date(w.store.clock.now)); // opens it
    const done = await w.admin.finalizeNow(id);
    expect(done.status).toBe('completed');
    expect(w.store.entries[0].status).toBe('submitted');
  });

  it('cancels a published challenge, tells everyone who joined, and blocks attempts', async () => {
    const w = world();
    const id = await publish(w);
    await w.students.join('u1', id);
    w.sent.length = 0;
    await w.admin.cancel(id, 'Exam board changed the syllabus');
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].body).toContain('syllabus');
    goLive(w);
    expect(await codeOf(w.students.start('u1', id))).toBe('cancelled');
    expect((await errOf(w.admin.cancel(id))).message).toContain("can't be cancelled");
  });
});

describe('recurring challenges', () => {
  it('drafts the next monthly edition — same prizes and settings, window moved a month, questions auto-picked — exactly once', async () => {
    const w = world();
    const id = await publish(w, {
      cadence: 'monthly',
      recurrence: 'monthly',
      autoPick: { examType: 'neco', subjects: ['mathematics'], count: 5 },
    });
    goLive(w);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 3 * HOUR);
    await w.lifecycle.runOnce(new Date(w.store.clock.now));
    await w.lifecycle.runOnce(new Date(w.store.clock.now));

    const drafts = w.store.challenges.filter((c) => c.previousOccurrenceId === id);
    expect(drafts).toHaveLength(1);
    const next = drafts[0];
    expect(next.status).toBe('draft');
    expect(next.title).toBe('NECO Maths Challenge');
    expect(next.prizes).toHaveLength(2);
    const original = await w.store.getChallenge(id);
    expect(next.startsAt).toEqual(new Date(Date.UTC(2026, 3, 1, 9, 0, 0))); // 1 Mar 09:00 → 1 Apr 09:00
    expect(next.endsAt.getTime() - next.startsAt.getTime()).toBe(original.endsAt.getTime() - original.startsAt.getTime());
    expect(original.nextOccurrenceId).toBe(next.id);
    expect(next.questionCount).toBe(5);
    expect(w.alerts.some((a) => a.context.title.includes('Next monthly challenge drafted'))).toBe(true);
  });

  it('does not draft a next edition for a one-off challenge', async () => {
    const w = world();
    await publish(w);
    goLive(w);
    w.store.clock.now = new Date(w.store.clock.now.getTime() + 3 * HOUR);
    await w.lifecycle.runOnce(new Date(w.store.clock.now));
    expect(w.store.challenges).toHaveLength(1);
  });
});

describe('student lists and admin insight', () => {
  it('sorts challenges into live, upcoming, completed and mine, and flags the ones for my exam', async () => {
    const w = world();
    w.store.targets.set('u1', ['neco']);
    w.store.targets.set('u2', ['waec']);
    const id = await publish(w);
    expect((await w.students.list('u1', 'upcoming')).items.map((i: any) => i.id)).toEqual([id]);
    expect((await w.students.list('u1', 'live')).items).toHaveLength(0);
    goLive(w);
    const live = await w.students.list('u1', 'live');
    expect(live.items[0].id).toBe(id);
    expect(live.items[0].recommended).toBe(true);
    expect((await w.students.list('u2', 'live')).items[0].recommended).toBe(false);
    expect((await w.students.list('u1', 'mine')).items).toHaveLength(0);
    await w.students.join('u1', id);
    const mine = await w.students.list('u1', 'mine');
    expect(mine.items[0].myEntry!.status).toBe('joined');
    expect(live.items[0].prizePoolNaira).toBe(70000);
  });

  it('reports participation, score spread and the hardest questions', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    for (const [u, n] of [['u1', 10], ['u2', 5], ['u3', 5]] as const) {
      await takeAttempt(w, u, id, n);
      await w.students.submit(u, id);
    }
    const a = await w.admin.analytics(id);
    expect(a.submitted).toBe(3);
    expect(a.averageScore).toBeCloseTo(6.67, 1);
    expect(a.scoreDistribution.reduce((s: number, b: any) => s + b.count, 0)).toBe(3);
    expect(a.questions).toHaveLength(10);
    expect(a.questions[0].correctPct).toBeLessThanOrEqual(a.questions[9].correctPct);
  });

  it('lists participants with the details an admin needs to pay a winner', async () => {
    const w = world();
    const id = await publish(w);
    goLive(w);
    await takeAttempt(w, 'u1', id, 8);
    await w.students.submit('u1', id);
    const p = await w.admin.participants(id, {});
    expect(p.items[0]).toEqual(expect.objectContaining({ name: 'Ada Obi', email: 'u1@x.test', status: 'submitted', score: 8 }));
  });
});
