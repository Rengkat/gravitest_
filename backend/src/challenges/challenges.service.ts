import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { EntitlementsService } from 'src/entitlements/entitlements.service';
import { tierAtLeast } from 'src/common/subscription-tier.util';
import { ChallengeStore, type UserLite } from './challenge.store';
import { ChallengeEntry } from './entities/challenge-entry.entity';
import type { Challenge } from './entities/challenge.entity';
import type { ChallengeQuestion } from './entities/challenge-question.entity';
import { ChallengeStatus, EntryStatus, LIMITS, type PrizeTier } from './challenge.types';
import { gradeEntry, maxScore } from './logic/scoring';
import { topPercent } from './logic/ranking';
import { buildAttemptOrder } from './logic/shuffle';
import { prizeForRank, prizePoolNaira } from './logic/prizes';
import { computeDeadline, phaseOf, secondsBetween, type Phase } from './logic/schedule';

/** Errors carry a stable `code` so the app can react (show "upgrade", "full", "time is up"…) instead of parsing text. */
function fail(status: HttpStatus, code: string, message: string, extra: Record<string, unknown> = {}): never {
  throw new HttpException({ statusCode: status, code, message, ...extra }, status);
}

/** "Emeka Okafor" -> "Emeka O." — enough to recognise a friend, little enough to protect a child's name. */
export function shortName(u: Pick<UserLite, 'firstName' | 'lastName'> | undefined): string {
  if (!u) return 'A student';
  const last = u.lastName?.trim();
  return `${u.firstName ?? 'Student'}${last ? ` ${last[0].toUpperCase()}.` : ''}`.trim();
}

export interface MyEntryView {
  status: EntryStatus;
  score: number | null;
  rank: number | null;
  prizeRank: number | null;
  startedAt: Date | null;
  deadlineAt: Date | null;
}

@Injectable()
export class ChallengesService {
  constructor(
    protected readonly store: ChallengeStore,
    private readonly entitlements: EntitlementsService,
  ) {}

  /** Overridable in tests. */
  protected now(): Date {
    return new Date();
  }

  // ─── discovering challenges ────────────────────────────────────────────────

  async list(userId: string, tab: 'live' | 'upcoming' | 'completed' | 'mine' = 'live') {
    const now = this.now();
    let challenges: Challenge[];
    let entries: ChallengeEntry[];

    if (tab === 'mine') {
      entries = await this.store.entriesForUser(userId);
      challenges = (await this.store.listByIds(entries.map((e) => e.challengeId))).filter((c) => c.status !== ChallengeStatus.DRAFT);
      challenges.sort((a, b) => (b.startsAt?.getTime() ?? 0) - (a.startsAt?.getTime() ?? 0));
    } else {
      challenges = tab === 'live' ? await this.store.listLive(now) : tab === 'upcoming' ? await this.store.listUpcoming(now) : await this.store.listCompleted(30);
      entries = await this.store.entriesForUserIn(userId, challenges.map((c) => c.id));
    }

    const targets = await this.store.examTargetsOf(userId);
    const mine = new Map(entries.map((e) => [e.challengeId, e]));
    return {
      serverNow: now,
      items: challenges.map((c) => this.card(c, mine.get(c.id), targets)),
    };
  }

  async get(userId: string, id: string) {
    const c = await this.visible(id);
    const now = this.now();
    const entry = await this.store.getEntry(id, userId);
    const targets = await this.store.examTargetsOf(userId);
    return {
      ...this.card(c, entry ?? undefined, targets),
      description: c.description,
      prizeNote: c.prizeNote,
      rules: {
        pointsPerCorrect: c.pointsPerCorrect,
        penaltyPerWrong: c.penaltyPerWrong,
        shuffleQuestions: c.shuffleQuestions,
        shuffleOptions: c.shuffleOptions,
        leaderboardVisibility: c.leaderboardVisibility,
        maxScore: maxScore(c.questionCount, c.pointsPerCorrect),
      },
      phase: phaseOf(now, c),
      canJoin: await this.canJoin(userId, c, !!entry, now),
      serverNow: now,
    };
  }

  async hallOfFame(limit = 12) {
    const rows = await this.store.recentWinners(limit);
    const users = await this.store.getUsers(rows.map((r) => r.entry.userId));
    return rows.map(({ entry, challenge }) => ({
      challengeId: challenge.id,
      challengeTitle: challenge.title,
      examType: challenge.examType,
      theme: challenge.theme,
      finalizedAt: challenge.finalizedAt,
      rank: entry.rank,
      name: shortName(users.get(entry.userId)),
      avatarUrl: users.get(entry.userId)?.avatarUrl ?? null,
      score: entry.score,
      prize: prizeForRank(entry.rank, challenge.prizes)?.title ?? null,
    }));
  }

  // ─── joining and attempting ────────────────────────────────────────────────

  async join(userId: string, id: string) {
    const entry = await this.joinEntity(userId, id);
    return this.myEntry(entry);
  }

  /**
   * Starts the student's timer (joining them first if they have not joined yet). Starting twice — a double
   * tap, a refresh, a second device — never restarts or extends the clock: the same attempt is returned.
   */
  async start(userId: string, id: string) {
    const c = await this.visible(id);
    const now = this.now();
    if (c.status === ChallengeStatus.CANCELLED) fail(HttpStatus.CONFLICT, 'cancelled', 'This challenge was cancelled.');
    const phase = phaseOf(now, c);
    if (phase === 'ended') fail(HttpStatus.CONFLICT, 'ended', 'This challenge has ended.');
    if (phase !== 'live') fail(HttpStatus.CONFLICT, 'not_live', 'This challenge has not started yet.');

    let entry = await this.store.getEntry(id, userId);
    if (!entry) entry = await this.joinEntity(userId, id);
    if (entry.status === EntryStatus.SUBMITTED || entry.status === EntryStatus.DISQUALIFIED) {
      fail(HttpStatus.CONFLICT, 'already_submitted', 'You have already completed this challenge.');
    }

    const questions = await this.store.getQuestions(id);
    if (!questions.length) fail(HttpStatus.CONFLICT, 'no_questions', 'This challenge has no questions yet.');

    if (entry.status === EntryStatus.JOINED) {
      const order = buildAttemptOrder(
        questions.map((q) => ({ id: q.id, optionLabels: q.snapshot.options.map((o) => o.label) })),
        `${id}:${userId}`,
        { shuffleQuestions: c.shuffleQuestions, shuffleOptions: c.shuffleOptions },
      );
      await this.store.claimStart(entry.id, {
        status: EntryStatus.IN_PROGRESS,
        startedAt: now,
        deadlineAt: computeDeadline(now, c.durationMinutes, c.endsAt!),
        questionOrder: order.questionOrder,
        optionOrder: order.optionOrder,
      });
      // Whoever won the race, everyone reads the single stored attempt.
      entry = (await this.store.getEntryById(entry.id))!;
    }
    return this.attemptView(entry, questions, c, now);
  }

  async saveAnswer(userId: string, id: string, dto: { questionId: string; key: string | null }) {
    const entry = await this.store.getEntry(id, userId);
    if (!entry) fail(HttpStatus.NOT_FOUND, 'not_joined', 'You have not joined this challenge.');
    if (entry.status !== EntryStatus.IN_PROGRESS) fail(HttpStatus.CONFLICT, 'attempt_not_active', 'Your attempt is not in progress.');
    if (!entry.questionOrder?.includes(dto.questionId)) fail(HttpStatus.BAD_REQUEST, 'invalid_question', 'That question is not part of your attempt.');
    if (dto.key !== null && !entry.optionOrder?.[dto.questionId]?.includes(dto.key)) {
      fail(HttpStatus.BAD_REQUEST, 'invalid_option', 'That is not one of the options.');
    }

    const res = await this.store.saveAnswer(entry.id, dto.questionId, dto.key, LIMITS.answerGraceMs);
    if (!res.ok) {
      const fresh = await this.store.getEntryById(entry.id);
      if (fresh?.status !== EntryStatus.IN_PROGRESS) fail(HttpStatus.CONFLICT, 'attempt_not_active', 'Your attempt is not in progress.');
      fail(HttpStatus.CONFLICT, 'time_up', "Time's up — your answers so far will be submitted.");
    }
    return { saved: true, answered: res.answered };
  }

  async reportFocusLoss(userId: string, id: string, blur: number) {
    const entry = await this.store.getEntry(id, userId);
    if (entry?.status === EntryStatus.IN_PROGRESS) await this.store.saveBlur(entry.id, blur);
    return { ok: true };
  }

  /** Idempotent: submitting twice returns the same result. */
  async submit(userId: string, id: string) {
    const c = await this.visible(id);
    const entry = await this.store.getEntry(id, userId);
    if (!entry) fail(HttpStatus.NOT_FOUND, 'not_joined', 'You have not joined this challenge.');
    if (entry.status === EntryStatus.JOINED) fail(HttpStatus.CONFLICT, 'not_started', 'You have not started this challenge.');
    if (entry.status === EntryStatus.IN_PROGRESS) await this.finish(entry, c, await this.store.getQuestions(id), this.now());
    return this.result(userId, id);
  }

  /** Called by the lifecycle for attempts whose time ran out (or whose challenge closed) without a submit. */
  async autoSubmit(entry: ChallengeEntry, c: Challenge, questions: ChallengeQuestion[], at: Date): Promise<boolean> {
    return this.finish(entry, c, questions, at);
  }

  private async finish(entry: ChallengeEntry, c: Challenge, questions: ChallengeQuestion[], at: Date): Promise<boolean> {
    const grade = gradeEntry(
      questions.map((q) => ({ id: q.id, correctLabel: q.snapshot.correctLabel })),
      entry.answers ?? {},
      { pointsPerCorrect: c.pointsPerCorrect, penaltyPerWrong: c.penaltyPerWrong },
    );
    // Time on the clock stops at the student's deadline or the challenge's close, whichever is first —
    // submitting late cannot make an answer set "faster", and cannot be penalised beyond the allowed time.
    const stop = new Date(Math.min(at.getTime(), entry.deadlineAt?.getTime() ?? Infinity, c.endsAt?.getTime() ?? Infinity));
    const claimed = await this.store.claimSubmit(entry.id, {
      status: EntryStatus.SUBMITTED,
      submittedAt: stop,
      score: grade.score,
      correctCount: grade.correct,
      wrongCount: grade.wrong,
      unansweredCount: grade.unanswered,
      timeTakenSec: secondsBetween(entry.startedAt ?? stop, stop),
    });
    if (claimed) await this.store.countSubmitted(c.id);
    return claimed;
  }

  // ─── results ───────────────────────────────────────────────────────────────

  async result(userId: string, id: string) {
    const c = await this.visible(id);
    const entry = await this.store.getEntry(id, userId);
    if (!entry) fail(HttpStatus.NOT_FOUND, 'not_joined', 'You have not joined this challenge.');

    const completed = c.status === ChallengeStatus.COMPLETED;
    const submitted = entry.status === EntryStatus.SUBMITTED;
    let rank: number | null = null;
    if (submitted) {
      if (completed) rank = entry.rank;
      else if (c.leaderboardVisibility === 'live') {
        rank = (await this.store.countBetter(id, { id: entry.id, score: entry.score, timeTakenSec: entry.timeTakenSec ?? 0, submittedAt: entry.submittedAt! })) + 1;
      }
    }
    const total = c.submittedCount;
    const prize = prizeForRank(entry.prizeRank, c.prizes);

    return {
      status: entry.status,
      challenge: { id: c.id, title: c.title, status: c.status, endsAt: c.endsAt, examType: c.examType, theme: c.theme },
      score: submitted ? entry.score : null,
      maxScore: maxScore(c.questionCount, c.pointsPerCorrect),
      correct: entry.correctCount,
      wrong: entry.wrongCount,
      unanswered: entry.unansweredCount,
      questionCount: c.questionCount,
      timeTakenSec: entry.timeTakenSec,
      rank,
      isFinalRank: completed && rank !== null,
      totalSubmitted: total,
      topPercent: rank && total ? topPercent(rank, total) : null,
      prize: completed ? prize : null,
      prizeRank: completed ? entry.prizeRank : null,
      prizeStatus: completed ? entry.prizeStatus : 'none',
      claimContact: entry.claimContact,
      disqualifyReason: entry.status === EntryStatus.DISQUALIFIED ? entry.disqualifyReason : null,
      // Answers stay secret until the challenge is over, so nobody can pass them to a later starter.
      reviewAvailable: completed && submitted,
      review: completed && submitted ? await this.review(entry, id) : null,
    };
  }

  private async review(entry: ChallengeEntry, challengeId: string) {
    const questions = new Map((await this.store.getQuestions(challengeId)).map((q) => [q.id, q]));
    return (entry.questionOrder ?? []).flatMap((qid, index) => {
      const q = questions.get(qid);
      if (!q) return [];
      const picked = entry.answers?.[qid] ?? null;
      const order = entry.optionOrder?.[qid] ?? q.snapshot.options.map((o) => o.label);
      const byLabel = new Map(q.snapshot.options.map((o) => [o.label, o]));
      return [
        {
          id: q.id,
          index: index + 1,
          questionText: q.snapshot.questionText,
          imageUrl: q.snapshot.imageUrl,
          passageText: q.snapshot.passageText,
          explanation: q.snapshot.explanation,
          subject: q.snapshot.subject,
          topic: q.snapshot.topic,
          pickedKey: picked,
          correctKey: q.snapshot.correctLabel,
          isCorrect: picked === q.snapshot.correctLabel,
          options: order.map((label) => ({ key: label, text: byLabel.get(label)?.text ?? '', imageUrl: byLabel.get(label)?.imageUrl ?? null })),
        },
      ];
    });
  }

  async leaderboard(userId: string, id: string, limit = 50) {
    const c = await this.visible(id);
    const completed = c.status === ChallengeStatus.COMPLETED;
    if (!completed && c.leaderboardVisibility === 'after_close') {
      return { hidden: true, final: false, total: 0, entries: [], me: null };
    }
    const rows = await this.store.submittedBestFirst(id, limit);
    const users = await this.store.getUsers(rows.map((r) => r.userId));
    const entries = rows.map((r, i) => ({
      rank: completed && r.rank ? r.rank : i + 1,
      name: shortName(users.get(r.userId)),
      avatarUrl: users.get(r.userId)?.avatarUrl ?? null,
      score: r.score,
      timeTakenSec: r.timeTakenSec,
      isMe: r.userId === userId,
      prizeRank: completed ? r.prizeRank : null,
    }));

    const mine = await this.store.getEntry(id, userId);
    let me: { rank: number; score: number; timeTakenSec: number | null } | null = null;
    if (mine?.status === EntryStatus.SUBMITTED) {
      const rank = completed && mine.rank ? mine.rank : (await this.store.countBetter(id, { id: mine.id, score: mine.score, timeTakenSec: mine.timeTakenSec ?? 0, submittedAt: mine.submittedAt! })) + 1;
      me = { rank, score: mine.score, timeTakenSec: mine.timeTakenSec };
    }
    return { hidden: false, final: completed, total: c.submittedCount, entries, me };
  }

  async setClaimContact(userId: string, id: string, contact: string) {
    const entry = await this.store.getEntry(id, userId);
    if (!entry?.prizeRank) fail(HttpStatus.FORBIDDEN, 'not_a_winner', 'Only prize winners can add contact details.');
    entry.claimContact = contact.trim();
    await this.store.saveEntry(entry);
    return { claimContact: entry.claimContact };
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private async visible(id: string): Promise<Challenge> {
    const c = await this.store.getChallenge(id);
    if (!c || c.status === ChallengeStatus.DRAFT) throw new NotFoundException('Challenge not found.');
    return c;
  }

  private async joinEntity(userId: string, id: string): Promise<ChallengeEntry> {
    const c = await this.visible(id);
    const existing = await this.store.getEntry(id, userId);
    if (existing) return existing;

    const reason = await this.joinBlocker(userId, c, this.now());
    if (reason) this.throwJoinBlock(reason, c);

    if (!(await this.store.reserveSeat(id))) fail(HttpStatus.CONFLICT, 'challenge_full', 'This challenge is full.');
    try {
      return await this.store.insertEntry(id, userId);
    } catch (err) {
      await this.store.releaseSeat(id);
      if ((err as { code?: string }).code === '23505') {
        const winner = await this.store.getEntry(id, userId);
        if (winner) return winner;
      }
      throw err;
    }
  }

  /** Why this student cannot join right now, or null if they can. */
  private async joinBlocker(userId: string, c: Challenge, now: Date): Promise<'cancelled' | 'closed' | 'ended' | 'not_open' | 'tier' | 'full' | null> {
    if (c.status === ChallengeStatus.CANCELLED) return 'cancelled';
    if (c.status === ChallengeStatus.COMPLETED || c.status === ChallengeStatus.FINALIZING) return 'closed';
    const phase: Phase = phaseOf(now, c);
    if (phase === 'ended') return 'ended';
    if (phase === 'not_open') return 'not_open';
    if (c.minTier && !tierAtLeast(await this.entitlements.resolveTier(userId), c.minTier as any)) return 'tier';
    if (c.maxParticipants !== null && c.participantCount >= c.maxParticipants) return 'full';
    return null;
  }

  private throwJoinBlock(reason: NonNullable<Awaited<ReturnType<ChallengesService['joinBlocker']>>>, c: Challenge): never {
    switch (reason) {
      case 'tier':
        return fail(HttpStatus.FORBIDDEN, 'tier_required', `This challenge is for ${c.minTier} members and above.`, { minTier: c.minTier });
      case 'full':
        return fail(HttpStatus.CONFLICT, 'challenge_full', 'This challenge is full.');
      case 'not_open':
        return fail(HttpStatus.FORBIDDEN, 'not_open', 'Registration has not opened yet.');
      case 'cancelled':
        return fail(HttpStatus.CONFLICT, 'cancelled', 'This challenge was cancelled.');
      default:
        return fail(HttpStatus.CONFLICT, 'ended', 'This challenge has ended.');
    }
  }

  private async canJoin(userId: string, c: Challenge, alreadyJoined: boolean, now: Date) {
    if (alreadyJoined) return { ok: false, reason: 'joined' as const };
    const reason = await this.joinBlocker(userId, c, now);
    return reason ? { ok: false, reason, ...(reason === 'tier' ? { minTier: c.minTier } : {}) } : { ok: true as const };
  }

  private myEntry(e: ChallengeEntry): MyEntryView {
    const done = e.status === EntryStatus.SUBMITTED;
    return {
      status: e.status,
      score: done ? e.score : null,
      rank: e.rank,
      prizeRank: e.prizeRank,
      startedAt: e.startedAt,
      deadlineAt: e.deadlineAt,
    };
  }

  private card(c: Challenge, entry: ChallengeEntry | undefined, examTargets: string[]) {
    const recommended = !c.examType || examTargets.length === 0 || examTargets.includes(c.examType);
    return {
      id: c.id,
      title: c.title,
      cadence: c.cadence,
      examType: c.examType,
      subject: c.subject,
      theme: c.theme,
      status: c.status,
      registrationOpensAt: c.registrationOpensAt,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      durationMinutes: c.durationMinutes,
      questionCount: c.questionCount,
      participantCount: c.participantCount,
      maxParticipants: c.maxParticipants,
      minTier: c.minTier,
      prizes: c.prizes as PrizeTier[],
      prizePoolNaira: prizePoolNaira(c.prizes),
      recommended,
      myEntry: entry ? this.myEntry(entry) : null,
    };
  }

  private attemptView(entry: ChallengeEntry, questions: ChallengeQuestion[], c: Challenge, now: Date) {
    const byId = new Map(questions.map((q) => [q.id, q]));
    const order = entry.questionOrder ?? questions.map((q) => q.id);
    return {
      challengeId: c.id,
      title: c.title,
      status: entry.status,
      startedAt: entry.startedAt,
      deadlineAt: entry.deadlineAt,
      // The app counts down against the SERVER's clock (deadline − serverNow), never the device's.
      serverNow: now,
      durationMinutes: c.durationMinutes,
      total: order.length,
      answers: entry.answers ?? {},
      questions: order.flatMap((qid, i) => {
        const q = byId.get(qid);
        if (!q) return [];
        const byLabel = new Map(q.snapshot.options.map((o) => [o.label, o]));
        const labels = entry.optionOrder?.[qid] ?? q.snapshot.options.map((o) => o.label);
        return [
          {
            id: q.id,
            index: i + 1,
            questionText: q.snapshot.questionText,
            imageUrl: q.snapshot.imageUrl,
            passageText: q.snapshot.passageText,
            subject: q.snapshot.subject,
            // `key` is the option's original label, kept only so answers can be graded; the screen shows
            // A, B, C, D by position, so nobody can say "the answer is C" to a friend.
            options: labels.map((key) => ({ key, text: byLabel.get(key)?.text ?? '', imageUrl: byLabel.get(key)?.imageUrl ?? null })),
          },
        ];
      }),
    };
  }
}
