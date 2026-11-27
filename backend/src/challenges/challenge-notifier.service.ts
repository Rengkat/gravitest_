import { Injectable, Logger } from '@nestjs/common';
import { NotificationsService } from 'src/notifications/notifications.service';
import { NotificationChannel, NotificationType } from 'src/common/enums/enums';
import { ChallengeStore } from './challenge.store';
import type { Challenge } from './entities/challenge.entity';
import { prizePoolNaira } from './logic/prizes';

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;

function when(d: Date | null): string {
  if (!d) return 'soon';
  return d.toLocaleString('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

function prizeLine(c: Challenge): string {
  if (!c.prizes?.length) return '';
  const pool = prizePoolNaira(c.prizes);
  return pool > 0 ? ` Prize pool: ${naira(pool)}.` : ` 1st prize: ${c.prizes[0].title}.`;
}

/**
 * Every challenge notification, in one place: who gets it, and what it says. Sending never throws — a
 * notification problem must not break publishing, finalizing or a student's submission.
 */
@Injectable()
export class ChallengeNotifier {
  private readonly logger = new Logger(ChallengeNotifier.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly store: ChallengeStore,
  ) {}

  private url(c: Challenge): string {
    return `/dashboard/challenges/${c.id}`;
  }

  private async send(userIds: string[], type: NotificationType, title: string, body: string, c: Challenge, actionUrl = this.url(c)): Promise<void> {
    const ids = [...new Set(userIds)];
    if (!ids.length) return;
    try {
      await this.notifications.broadcast({
        userIds: ids,
        type,
        channel: NotificationChannel.IN_APP,
        title,
        body,
        actionUrl,
        metadata: { challengeId: c.id },
      });
    } catch (err) {
      this.logger.warn(`Challenge notification "${title}" failed: ${(err as Error).message}`);
    }
  }

  /** "A new challenge is open" — to the students it is meant for. */
  async announce(c: Challenge): Promise<void> {
    const audience = await this.store.audience(c.examType, c.audience === 'targeted');
    await this.send(
      audience,
      NotificationType.NEW_CONTENT,
      `🏆 New challenge: ${c.title}`,
      `Starts ${when(c.startsAt)}.${prizeLine(c)} Join now and compete for the top spot!`,
      c,
    );
  }

  async startingSoon(c: Challenge, window: '24h' | '1h'): Promise<void> {
    if (window === '24h') {
      const audience = await this.store.audience(c.examType, c.audience === 'targeted');
      await this.send(audience, NotificationType.NEW_CONTENT, `⏰ Tomorrow: ${c.title}`, `Starts ${when(c.startsAt)}. Not joined yet? Grab your spot.`, c);
    } else {
      const joined = await this.store.entrantIds(c.id, ['joined']);
      await this.send(joined, NotificationType.NEW_CONTENT, `⏰ Starting in 1 hour: ${c.title}`, `Get ready — your challenge opens at ${when(c.startsAt)}.`, c);
    }
  }

  async live(c: Challenge): Promise<void> {
    const joined = await this.store.entrantIds(c.id, ['joined']);
    await this.send(joined, NotificationType.NEW_CONTENT, `🔥 It's live: ${c.title}`, `The challenge is open now. You have ${c.durationMinutes} minutes once you start — good luck!`, c);
  }

  async endingSoon(c: Challenge): Promise<void> {
    const open = await this.store.entrantIds(c.id, ['joined', 'in_progress']);
    await this.send(open, NotificationType.NEW_CONTENT, `⌛ 1 hour left: ${c.title}`, `The challenge closes at ${when(c.endsAt)}. Finish your attempt before it ends.`, c);
  }

  async cancelled(c: Challenge): Promise<void> {
    const entrants = await this.store.entrantIds(c.id, ['joined', 'in_progress', 'submitted']);
    await this.send(entrants, NotificationType.SYSTEM, `${c.title} was cancelled`, c.cancelReason ? c.cancelReason : 'This challenge will not take place.', c);
  }

  /** Personal message for each prize winner, and one shared "results are out" for everyone else who took part. */
  async resultsReady(c: Challenge, ranked: Array<{ userId: string; rank: number }>): Promise<void> {
    const prizeRanks = new Set(c.prizes.map((p) => p.rank));
    const winners = ranked.filter((r) => prizeRanks.has(r.rank));
    for (const w of winners) {
      const prize = c.prizes.find((p) => p.rank === w.rank)!;
      await this.send(
        [w.userId],
        NotificationType.ACHIEVEMENT_UNLOCKED,
        `🥇 You placed #${w.rank} in ${c.title}!`,
        `You won: ${prize.title}. Open the challenge to add your contact details so we can get your prize to you.`,
        c,
      );
    }
    const winnerIds = new Set(winners.map((w) => w.userId));
    await this.send(
      ranked.filter((r) => !winnerIds.has(r.userId)).map((r) => r.userId),
      NotificationType.RESULT_PUBLISHED,
      `📊 Results are out: ${c.title}`,
      `See where you placed out of ${ranked.length} students, and review every answer.`,
      c,
    );
  }

  async adminAlert(c: Challenge, title: string, body: string): Promise<void> {
    try {
      await this.notifications.notifyAdmins({
        type: NotificationType.SYSTEM,
        context: { title, body, actionUrl: `/admin/challenges/${c.id}` },
        actionUrl: `/admin/challenges/${c.id}`,
      });
    } catch (err) {
      this.logger.warn(`Admin alert "${title}" failed: ${(err as Error).message}`);
    }
  }
}
