import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ChallengeStore } from './challenge.store';
import { ChallengeNotifier } from './challenge-notifier.service';
import { ChallengeQuestionsService } from './challenge-questions.service';
import { ChallengesService } from './challenges.service';
import type { Challenge } from './entities/challenge.entity';
import { ChallengeStatus, LIMITS } from './challenge.types';
import { assignPrizes, rankEntries } from './logic/ranking';
import { nextWindow } from './logic/schedule';

const HOUR = 3_600_000;

/**
 * Moves challenges through their life on a one-minute heartbeat: open → remind → auto-submit abandoned
 * attempts → close → rank → announce winners → draft the next occurrence.
 *
 * Every step is safe to run twice or on two servers at once: state changes are single conditional UPDATEs
 * (only one caller wins) and each notification is guarded by a once-only flag.
 */
@Injectable()
export class ChallengeLifecycleService {
  private readonly logger = new Logger(ChallengeLifecycleService.name);
  private running = false;

  constructor(
    private readonly store: ChallengeStore,
    private readonly students: ChallengesService,
    private readonly notifier: ChallengeNotifier,
    private readonly questions: ChallengeQuestionsService,
  ) {}

  protected now(): Date {
    return new Date();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    if (this.running) return; // never overlap with a run that is still going
    this.running = true;
    try {
      await this.runOnce(this.now());
    } catch (err) {
      this.logger.error(`Challenge tick failed: ${(err as Error).message}`, (err as Error).stack);
    } finally {
      this.running = false;
    }
  }

  async runOnce(now: Date): Promise<void> {
    await this.openDue(now);
    await this.sendReminders(now);
    await this.submitExpired(now);
    for (const c of await this.store.dueToClose(now)) await this.safely(() => this.finalize(c.id), `finalize ${c.id}`);
    for (const c of await this.store.stuckFinalizing(new Date(now.getTime() - 10 * 60_000))) {
      await this.safely(() => this.finalize(c.id, true), `retry finalize ${c.id}`);
    }
  }

  private async safely(fn: () => Promise<unknown>, label: string) {
    try {
      await fn();
    } catch (err) {
      this.logger.error(`${label} failed: ${(err as Error).message}`);
    }
  }

  private async openDue(now: Date) {
    for (const c of await this.store.dueToOpen(now)) {
      if (!(await this.store.transition(c.id, [ChallengeStatus.SCHEDULED], { status: ChallengeStatus.LIVE }))) continue;
      if (await this.store.claimNotified(c.id, 'live')) await this.safely(() => this.notifier.live(c), `notify live ${c.id}`);
    }
  }

  private async sendReminders(now: Date) {
    for (const c of await this.store.scheduledBetween(now, new Date(now.getTime() + 24 * HOUR))) {
      if (!(await this.store.claimNotified(c.id, 'start24'))) continue;
      // Published inside the last 24h? The announcement already said it; a "tomorrow" reminder would just repeat it.
      const announcedRecently = c.publishedAt && c.startsAt!.getTime() - c.publishedAt.getTime() <= 24 * HOUR;
      if (!announcedRecently) await this.safely(() => this.notifier.startingSoon(c, '24h'), `24h reminder ${c.id}`);
    }
    for (const c of await this.store.scheduledBetween(now, new Date(now.getTime() + HOUR))) {
      if (await this.store.claimNotified(c.id, 'start1')) await this.safely(() => this.notifier.startingSoon(c, '1h'), `1h reminder ${c.id}`);
    }
    for (const c of await this.store.liveEndingBefore(now, new Date(now.getTime() + HOUR))) {
      if (!(await this.store.claimNotified(c.id, 'end1'))) continue;
      // A window of two hours or less is "ending soon" the whole time; skip the nag.
      if (c.endsAt!.getTime() - c.startsAt!.getTime() > 2 * HOUR) await this.safely(() => this.notifier.endingSoon(c), `end reminder ${c.id}`);
    }
  }

  /** Attempts whose timer ran out and were never submitted (closed tab, dead phone) are graded as they stood. */
  private async submitExpired(now: Date) {
    const expired = await this.store.expiredInProgress(new Date(now.getTime() - LIMITS.autoSubmitGraceMs), 200);
    const cache = new Map<string, { c: Challenge; qs: Awaited<ReturnType<ChallengeStore['getQuestions']>> } | null>();
    for (const entry of expired) {
      if (!cache.has(entry.challengeId)) {
        const c = await this.store.getChallenge(entry.challengeId);
        cache.set(entry.challengeId, c ? { c, qs: await this.store.getQuestions(c.id) } : null);
      }
      const ctx = cache.get(entry.challengeId);
      if (ctx) await this.safely(() => this.students.autoSubmit(entry, ctx.c, ctx.qs, entry.deadlineAt ?? now), `auto-submit ${entry.id}`);
    }
  }

  /** Closes a challenge: grades everyone still going, ranks, assigns prizes, announces, drafts the next one. */
  async finalize(challengeId: string, retry = false): Promise<void> {
    const from = retry ? [ChallengeStatus.FINALIZING] : [ChallengeStatus.LIVE, ChallengeStatus.SCHEDULED];
    // Bumping updatedAt on a retry stops a second server from retrying the same one a moment later.
    if (!(await this.store.transition(challengeId, from, { status: ChallengeStatus.FINALIZING, updatedAt: new Date() } as Partial<Challenge>))) return;

    const c = (await this.store.getChallenge(challengeId))!;
    const questions = await this.store.getQuestions(challengeId);
    // The window is over: anything still in progress is graded now (their time is capped at the close).
    for (const entry of await this.store.entriesInProgress(challengeId)) {
      await this.students.autoSubmit(entry, c, questions, c.endsAt ?? this.now());
    }

    const ranked = await this.rerank(challengeId);
    await this.store.recountEntries(challengeId);
    await this.store.transition(challengeId, [ChallengeStatus.FINALIZING], { status: ChallengeStatus.COMPLETED, finalizedAt: this.now() });

    const done = (await this.store.getChallenge(challengeId))!;
    if (await this.store.claimNotified(challengeId, 'results')) {
      await this.safely(() => this.notifier.resultsReady(done, ranked.map((r) => ({ userId: r.userId, rank: r.rank }))), `results ${challengeId}`);
      const winners = ranked.filter((r) => done.prizes.some((p) => p.rank === r.rank)).length;
      await this.notifier.adminAlert(
        done,
        `🏁 "${done.title}" is finished`,
        winners
          ? `${ranked.length} students took part. ${winners} winner${winners === 1 ? '' : 's'} are waiting for their prize — open the challenge to see their details and mark payouts.`
          : `${ranked.length} students took part.`,
      );
    }
    await this.safely(() => this.createNextOccurrence(done), `next occurrence of ${challengeId}`);
  }

  /** Recomputes final ranks and prize places from the submitted, non-disqualified entries. Safe to repeat. */
  async rerank(challengeId: string) {
    const c = (await this.store.getChallenge(challengeId))!;
    const entries = await this.store.submittedBestFirst(challengeId);
    const ranked = rankEntries(
      entries.map((e) => ({ entryId: e.id, userId: e.userId, score: e.score, timeTakenSec: e.timeTakenSec ?? 0, submittedAt: e.submittedAt! })),
    );
    const prizeRanks = assignPrizes(ranked, c.prizes);
    await this.store.applyRanks(
      challengeId,
      ranked.map((r) => ({ entryId: r.entryId, rank: r.rank, prizeRank: prizeRanks.get(r.entryId) ?? null, prizeStatus: prizeRanks.has(r.entryId) ? 'pending' : 'none' })),
    );
    return ranked;
  }

  /** Drafts the next monthly/weekly/yearly edition (never publishes it — an admin reviews it first). */
  async createNextOccurrence(c: Challenge): Promise<string | null> {
    if (c.recurrence === 'none' || c.nextOccurrenceId || !c.startsAt || !c.endsAt) return null;
    const win = nextWindow(c.startsAt, c.endsAt, c.recurrence);
    const shift = win.startsAt.getTime() - c.startsAt.getTime();

    const draft = await this.store.createChallenge({
      title: c.title,
      description: c.description,
      cadence: c.cadence,
      examType: c.examType,
      subject: c.subject,
      theme: c.theme,
      status: ChallengeStatus.DRAFT,
      startsAt: win.startsAt,
      endsAt: win.endsAt,
      registrationOpensAt: c.registrationOpensAt ? new Date(c.registrationOpensAt.getTime() + shift) : null,
      durationMinutes: c.durationMinutes,
      minTier: c.minTier,
      maxParticipants: c.maxParticipants,
      audience: c.audience,
      pointsPerCorrect: c.pointsPerCorrect,
      penaltyPerWrong: c.penaltyPerWrong,
      shuffleQuestions: c.shuffleQuestions,
      shuffleOptions: c.shuffleOptions,
      leaderboardVisibility: c.leaderboardVisibility,
      prizes: c.prizes,
      prizeNote: c.prizeNote,
      recurrence: c.recurrence,
      autoPick: c.autoPick,
      createdBy: c.createdBy,
      previousOccurrenceId: c.id,
    });
    if (!(await this.store.claimNext(c.id, draft.id))) {
      await this.store.deleteChallenge(draft.id); // another server drafted it first
      return null;
    }

    let note = 'Add its questions, then publish.';
    if (c.autoPick) {
      const picked = await this.questions.autoPick(draft, c.autoPick, true);
      note = picked.found >= c.autoPick.count ? 'Its questions were picked automatically — review them, then publish.' : `Only ${picked.found} of ${c.autoPick.count} questions matched — add more, then publish.`;
    }
    await this.notifier.adminAlert(draft, `📅 Next ${c.recurrence} challenge drafted`, `"${draft.title}" is ready as a draft. ${note}`);
    return draft.id;
  }
}
