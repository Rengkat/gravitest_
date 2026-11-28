import { Injectable, NotFoundException } from '@nestjs/common';
import { ChallengeStore } from './challenge.store';
import { ChallengeNotifier } from './challenge-notifier.service';
import { ChallengeLifecycleService } from './challenge-lifecycle.service';
import { ChallengeQuestionsService } from './challenge-questions.service';
import type { Challenge } from './entities/challenge.entity';
import type { CreateChallengeDto, UpdateChallengeDto, QuestionBankQueryDto } from './dto/challenge.dto';
import { ChallengeInputError, ChallengeStatus, EntryStatus, LIMITS, PrizeStatus, type AutoPickFilters } from './challenge.types';
import { normalizePrizes } from './logic/prizes';
import { maxScore } from './logic/scoring';
import { shortName } from './challenges.service';

// What an admin may still change once a challenge is no longer a draft. Fairness first: anything that
// changes the questions, the clock or the scoring is locked the moment students can see it.
const EDITABLE_AFTER_PUBLISH: Record<string, readonly string[]> = {
  [ChallengeStatus.SCHEDULED]: ['title', 'description', 'theme', 'prizes', 'prizeNote', 'maxParticipants', 'endsAt', 'recurrence', 'autoPick'],
  [ChallengeStatus.LIVE]: ['title', 'description', 'theme', 'prizeNote', 'endsAt', 'recurrence', 'autoPick'],
  [ChallengeStatus.FINALIZING]: [],
  [ChallengeStatus.COMPLETED]: ['prizeNote', 'description', 'recurrence', 'autoPick'],
  [ChallengeStatus.CANCELLED]: [],
};

const DATE_FIELDS = ['registrationOpensAt', 'startsAt', 'endsAt'] as const;

@Injectable()
export class ChallengesAdminService {
  constructor(
    private readonly store: ChallengeStore,
    private readonly questions: ChallengeQuestionsService,
    private readonly lifecycle: ChallengeLifecycleService,
    private readonly notifier: ChallengeNotifier,
  ) {}

  protected now(): Date {
    return new Date();
  }

  // ─── building a challenge ──────────────────────────────────────────────────

  async create(dto: CreateChallengeDto, adminId: string) {
    const title = dto.title?.trim();
    if (!title) throw new ChallengeInputError('A challenge needs a title.');
    // The title is required by the database, so it must be part of the very first insert.
    const draft = await this.store.createChallenge({ title, status: ChallengeStatus.DRAFT, createdBy: adminId, prizes: [], notified: {} });
    return this.save(draft, dto, true);
  }

  async update(id: string, dto: UpdateChallengeDto) {
    const c = await this.mustGet(id);
    if (c.status !== ChallengeStatus.DRAFT) {
      const allowed = EDITABLE_AFTER_PUBLISH[c.status] ?? [];
      const locked = Object.keys(dto).filter((k) => (dto as Record<string, unknown>)[k] !== undefined && !allowed.includes(k));
      if (locked.length) {
        throw new ChallengeInputError(`Once a challenge is ${c.status}, you can't change: ${locked.join(', ')}. This keeps it fair for everyone who joined.`);
      }
    }
    return this.save(c, dto, false);
  }

  private async save(c: Challenge, dto: CreateChallengeDto | UpdateChallengeDto, isNew: boolean) {
    const d = dto as Record<string, any>;
    for (const f of ['title', 'description', 'cadence', 'examType', 'subject', 'theme', 'durationMinutes', 'minTier', 'maxParticipants', 'audience', 'pointsPerCorrect', 'penaltyPerWrong', 'shuffleQuestions', 'shuffleOptions', 'leaderboardVisibility', 'prizeNote', 'recurrence'] as const) {
      if (d[f] !== undefined) (c as any)[f] = typeof d[f] === 'string' ? d[f].trim() || null : d[f];
    }
    if (isNew && !c.title) throw new ChallengeInputError('A challenge needs a title.');
    for (const f of DATE_FIELDS) {
      if (d[f] !== undefined) c[f] = d[f] ? new Date(d[f]) : null;
    }
    if (d.prizes !== undefined) c.prizes = normalizePrizes(d.prizes);
    if (d.autoPick !== undefined) c.autoPick = d.autoPick ? { ...d.autoPick } : null;

    if (c.maxParticipants !== null && c.maxParticipants < c.participantCount) {
      throw new ChallengeInputError(`${c.participantCount} students have already joined, so the limit can't go below that.`);
    }
    if (c.startsAt && c.endsAt && c.endsAt <= c.startsAt) throw new ChallengeInputError('The challenge must end after it starts.');
    if (c.status !== ChallengeStatus.DRAFT && d.endsAt && c.endsAt && c.endsAt <= this.now()) {
      throw new ChallengeInputError('The new closing time must be in the future.');
    }
    return this.view(await this.store.saveChallenge(c));
  }

  async get(id: string) {
    const c = await this.mustGet(id);
    const questions = await this.store.getQuestions(id);
    return {
      ...this.view(c),
      maxScore: maxScore(c.questionCount, c.pointsPerCorrect),
      questions: questions.map((q) => ({
        id: q.id,
        questionId: q.questionId,
        position: q.position,
        questionText: q.snapshot.questionText,
        subject: q.snapshot.subject,
        topic: q.snapshot.topic,
        difficulty: q.snapshot.difficulty,
        year: q.snapshot.year,
        correctLabel: q.snapshot.correctLabel,
        optionCount: q.snapshot.options.length,
        hasImage: !!q.snapshot.imageUrl,
      })),
    };
  }

  async list(opts: { status?: string; q?: string; page?: number; limit?: number }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, opts.limit ?? 20);
    const { items, total } = await this.store.listAdmin({ status: opts.status, q: opts.q, page, limit });
    return { items: items.map((c) => this.view(c)), total, page, limit };
  }

  async remove(id: string) {
    const c = await this.mustGet(id);
    if (c.status !== ChallengeStatus.DRAFT) throw new ChallengeInputError('Only drafts can be deleted. Cancel a published challenge instead.');
    await this.store.deleteChallenge(id);
    return { deleted: true };
  }

  async clone(id: string, adminId: string) {
    const src = await this.mustGet(id);
    const copy = await this.store.createChallenge({
      title: `${src.title} (copy)`.slice(0, 120),
      description: src.description,
      cadence: src.cadence,
      examType: src.examType,
      subject: src.subject,
      theme: src.theme,
      status: ChallengeStatus.DRAFT,
      durationMinutes: src.durationMinutes,
      minTier: src.minTier,
      maxParticipants: src.maxParticipants,
      audience: src.audience,
      pointsPerCorrect: src.pointsPerCorrect,
      penaltyPerWrong: src.penaltyPerWrong,
      shuffleQuestions: src.shuffleQuestions,
      shuffleOptions: src.shuffleOptions,
      leaderboardVisibility: src.leaderboardVisibility,
      prizes: src.prizes,
      prizeNote: src.prizeNote,
      recurrence: src.recurrence,
      autoPick: src.autoPick,
      createdBy: adminId,
    });
    await this.questions.copy(id, copy.id);
    return this.view((await this.store.getChallenge(copy.id))!);
  }

  // ─── questions ─────────────────────────────────────────────────────────────

  async searchBank(q: QuestionBankQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const { items, total } = await this.store.searchBank(q, page, limit);
    const inChallenge = q.challengeId ? new Set((await this.store.getQuestions(q.challengeId)).map((r) => r.questionId)) : new Set<string>();
    return { total, page, limit, items: items.map((i) => ({ ...i, inChallenge: inChallenge.has(i.id) })) };
  }

  async addQuestions(id: string, questionIds: string[]) {
    await this.draftOnly(id);
    return this.questions.add(id, questionIds);
  }

  async removeQuestion(id: string, challengeQuestionId: string) {
    await this.draftOnly(id);
    if (!(await this.store.removeQuestion(id, challengeQuestionId))) throw new NotFoundException('Question not in this challenge.');
    const rest = await this.store.getQuestions(id);
    await this.store.setPositions(id, rest.map((r) => r.id));
    await this.store.setQuestionCount(id, rest.length);
    return { removed: true, questionCount: rest.length };
  }

  async reorder(id: string, orderedIds: string[]) {
    await this.draftOnly(id);
    const current = (await this.store.getQuestions(id)).map((q) => q.id);
    if (orderedIds.length !== current.length || !current.every((x) => orderedIds.includes(x))) {
      throw new ChallengeInputError('The new order must include every question in the challenge exactly once.');
    }
    await this.store.setPositions(id, orderedIds);
    return { ok: true };
  }

  async autoPick(id: string, filters: AutoPickFilters, apply: boolean) {
    const c = await this.draftOnly(id);
    return this.questions.autoPick(c, filters, apply);
  }

  // ─── lifecycle actions ─────────────────────────────────────────────────────

  async publish(id: string) {
    const c = await this.draftOnly(id);
    const now = this.now();
    const problems: string[] = [];

    if (!c.title?.trim()) problems.push('Add a title.');
    if (!c.startsAt || !c.endsAt) problems.push('Set when it starts and when it ends.');
    else {
      if (c.startsAt.getTime() < now.getTime() + 60_000) problems.push('It must start at least a minute from now.');
      if (c.endsAt <= c.startsAt) problems.push('It must end after it starts.');
      else if ((c.endsAt.getTime() - c.startsAt.getTime()) / 60_000 < c.durationMinutes) {
        problems.push(`The window is shorter than the ${c.durationMinutes}-minute timer, so nobody could ever get the full time.`);
      }
      if (c.registrationOpensAt && c.registrationOpensAt > c.startsAt) problems.push('Registration must open before the start.');
    }
    const count = (await this.store.getQuestions(id)).length;
    if (count < LIMITS.minQuestions) problems.push(`Add at least ${LIMITS.minQuestions} questions (it has ${count}).`);
    if (problems.length) throw new ChallengeInputError(problems.join(' '));

    c.questionCount = await this.questions.refreshSnapshots(id);

    const published = await this.store.transition(id, [ChallengeStatus.DRAFT], {
      status: ChallengeStatus.SCHEDULED,
      publishedAt: now,
      questionCount: c.questionCount,
    });
    if (!published) throw new ChallengeInputError('This challenge was already published.');

    const fresh = (await this.store.getChallenge(id))!;
    if (await this.store.claimNotified(id, 'announced')) await this.notifier.announce(fresh);
    return this.view(fresh);
  }

  async cancel(id: string, reason?: string) {
    const c = await this.mustGet(id);
    const ok = await this.store.transition(id, [ChallengeStatus.SCHEDULED, ChallengeStatus.LIVE], {
      status: ChallengeStatus.CANCELLED,
      cancelledAt: this.now(),
      cancelReason: reason?.trim() || null,
    });
    if (!ok) throw new ChallengeInputError(c.status === ChallengeStatus.DRAFT ? 'Delete a draft instead of cancelling it.' : `A ${c.status} challenge can't be cancelled.`);
    await this.notifier.cancelled((await this.store.getChallenge(id))!);
    return this.view((await this.store.getChallenge(id))!);
  }

  /** Ends a live challenge right now and announces the winners. */
  async finalizeNow(id: string) {
    const c = await this.mustGet(id);
    if (c.status !== ChallengeStatus.LIVE) throw new ChallengeInputError('Only a live challenge can be ended early.');
    await this.store.transition(id, [ChallengeStatus.LIVE], { endsAt: this.now() });
    await this.lifecycle.finalize(id);
    return this.view((await this.store.getChallenge(id))!);
  }

  // ─── people & prizes ───────────────────────────────────────────────────────

  async participants(id: string, opts: { page?: number; limit?: number; search?: string }) {
    await this.mustGet(id);
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, opts.limit ?? 25);
    const { items, total } = await this.store.listParticipants(id, page, limit, opts.search?.trim() || undefined);
    const users = await this.store.getUsers(items.map((e) => e.userId));
    return {
      total,
      page,
      limit,
      items: items.map((e) => {
        const u = users.get(e.userId);
        return {
          entryId: e.id,
          userId: e.userId,
          name: u ? `${u.firstName} ${u.lastName}`.trim() : 'Unknown',
          shortName: shortName(u),
          email: u?.email ?? null,
          phone: u?.phoneNumber ?? null,
          status: e.status,
          score: e.score,
          correct: e.correctCount,
          wrong: e.wrongCount,
          unanswered: e.unansweredCount,
          timeTakenSec: e.timeTakenSec,
          rank: e.rank,
          focusLost: e.integrity?.blur ?? 0,
          prizeRank: e.prizeRank,
          prizeStatus: e.prizeStatus,
          prizeNote: e.prizeNote,
          claimContact: e.claimContact,
          disqualifyReason: e.disqualifyReason,
          submittedAt: e.submittedAt,
        };
      }),
    };
  }

  async disqualify(id: string, entryId: string, reason: string) {
    const c = await this.mustGet(id);
    const entry = await this.store.getEntryById(entryId);
    if (!entry || entry.challengeId !== id) throw new NotFoundException('Entry not found in this challenge.');
    entry.status = EntryStatus.DISQUALIFIED;
    entry.disqualifyReason = reason.trim();
    await this.store.saveEntry(entry);
    // After results are out, taking someone out moves everyone below them up — and a new prize winner may appear.
    if (c.status === ChallengeStatus.COMPLETED) {
      await this.lifecycle.rerank(id);
      await this.store.recountEntries(id);
    }
    return { disqualified: true, reranked: c.status === ChallengeStatus.COMPLETED };
  }

  async setPrizeStatus(id: string, entryId: string, status: string, note?: string) {
    const entry = await this.store.getEntryById(entryId);
    if (!entry || entry.challengeId !== id) throw new NotFoundException('Entry not found in this challenge.');
    if (!entry.prizeRank) throw new ChallengeInputError('This student has no prize to update.');
    if (![PrizeStatus.PENDING, PrizeStatus.PAID, PrizeStatus.FORFEITED].includes(status as any)) throw new ChallengeInputError('Unknown prize status.');
    entry.prizeStatus = status as PrizeStatus;
    if (note !== undefined) entry.prizeNote = note.trim() || null;
    await this.store.saveEntry(entry);
    return { entryId, prizeStatus: entry.prizeStatus, prizeNote: entry.prizeNote };
  }

  // ─── insight ───────────────────────────────────────────────────────────────

  async analytics(id: string) {
    const c = await this.mustGet(id);
    const questions = await this.store.getQuestions(id);
    const entries = await this.store.entriesForAnalytics(id);
    const n = entries.length;
    const max = maxScore(c.questionCount, c.pointsPerCorrect) || 1;

    const buckets = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i * 10 + 10, count: 0 }));
    for (const e of entries) buckets[Math.min(9, Math.floor((e.score / max) * 10))].count++;

    return {
      participants: c.participantCount,
      submitted: c.submittedCount,
      completionRate: c.participantCount ? Math.round((c.submittedCount / c.participantCount) * 100) : 0,
      averageScore: n ? Math.round((entries.reduce((s, e) => s + e.score, 0) / n) * 100) / 100 : 0,
      averageTimeSec: n ? Math.round(entries.reduce((s, e) => s + (e.timeTakenSec ?? 0), 0) / n) : 0,
      maxScore: max,
      scoreDistribution: buckets,
      // Which questions were hardest: lowest "got it right" first.
      questions: questions
        .map((q) => {
          const picks: Record<string, number> = {};
          let right = 0;
          let answered = 0;
          for (const e of entries) {
            const a = e.answers?.[q.id];
            if (!a) continue;
            answered++;
            picks[a] = (picks[a] ?? 0) + 1;
            if (a === q.snapshot.correctLabel) right++;
          }
          return {
            id: q.id,
            position: q.position,
            questionText: q.snapshot.questionText.slice(0, 140),
            correctLabel: q.snapshot.correctLabel,
            answeredPct: n ? Math.round((answered / n) * 100) : 0,
            correctPct: n ? Math.round((right / n) * 100) : 0,
            optionPicks: picks,
          };
        })
        .sort((a, b) => a.correctPct - b.correctPct),
    };
  }

  // ─── internals ─────────────────────────────────────────────────────────────

  private async mustGet(id: string): Promise<Challenge> {
    const c = await this.store.getChallenge(id);
    if (!c) throw new NotFoundException('Challenge not found.');
    return c;
  }

  private async draftOnly(id: string): Promise<Challenge> {
    const c = await this.mustGet(id);
    if (c.status !== ChallengeStatus.DRAFT) throw new ChallengeInputError("This challenge is already published, so its questions can't be changed.");
    return c;
  }

  private view(c: Challenge) {
    return { ...c };
  }
}
