import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import {
  GameEndReason,
  GameSession,
  GameSessionStatus,
  GameSlug,
  ScholarAnswerLogEntry,
  ScholarCurrentHints,
  ScholarSessionConfig,
} from './entities/game-session.entity';
import { QuestionsService } from 'src/questions/questions.service';
import { StudentsService } from 'src/students/students.service';
import { SubscriptionsService } from 'src/subscriptions/subscriptions.service';
import { Subject, SubscriptionTier } from 'src/common/enums/enums';
import { StartScholarSessionDto } from './dto/scholar-game.dto';
import { ScholarSettingsService } from './scholar-settings.service';
import {
  DEFAULT_SCHOLAR_SETTINGS,
  ScholarSettings,
  Tier,
  audiencePoll,
  fiftyFifty,
  guaranteedPrize,
  hasTimedOut,
  phoneHint,
  planTiers,
  QUESTION_CLOCK_DELAY_MS,
  secondsRemaining,
  tierForIndex,
  walkAwayPrize,
  xpForPrize,
} from './scholar-rules';

const INCENTIVE_ELIGIBLE_TIERS = new Set([
  SubscriptionTier.BASIC,
  SubscriptionTier.STANDARD,
  SubscriptionTier.PREMIUM,
  SubscriptionTier.ENTERPRISE,
]);

const SLUG = GameSlug.WHO_WANTS_TO_BE_A_SCHOLAR;
const TIERS: Tier[] = ['easy', 'medium', 'hard'];

export interface SafeGameOption {
  label: string;
  text: string;
  imageUrl: string | null;
}
export interface SafeGameQuestion {
  id: string;
  text: string;
  imageUrl: string | null;
  options: SafeGameOption[];
  passage: {
    title: string | null;
    instructions: string | null;
    passageText: string | null;
    passageImageUrl: string | null;
  } | null;
}

/** Everything the client needs to render (or resume) the current question. */
export interface ScholarSessionView {
  sessionId: string;
  subject: Subject;
  index: number; // 0-based
  total: number;
  question: SafeGameQuestion;
  secondsRemaining: number | null; // null = untimed
  timePerQuestionSec: number;
  currentPrize: number; // prize already earned (before this question)
  guaranteedPrize: number;
  config: ScholarSessionConfig;
  lifelinesUsed: Record<string, boolean>;
  hints: ScholarCurrentHints | null;
}

@Injectable()
export class GamesService {
  constructor(
    @InjectRepository(GameSession)
    private readonly sessionRepo: Repository<GameSession>,
    private readonly questionsService: QuestionsService,
    private readonly studentsService: StudentsService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly settingsService: ScholarSettingsService,
  ) {}

  // ───────────────────────── CONFIG / SUBJECTS ─────────────────────────

  /** What the client may know about the rules (no secrets in here). */
  async getPublicConfig() {
    const s = await this.settingsService.get();
    return {
      status: s.status,
      questionsPerGame: s.questionsPerGame,
      timePerQuestionSec: s.timePerQuestionSec,
      prizeLadder: s.prizeLadder,
      milestoneIndexes: s.milestoneIndexes,
      lifelines: s.lifelines,
      walkAwayPays: s.walkAwayPays,
      leaderboardEnabled: s.leaderboardEnabled,
      soundDefaultOn: s.soundDefaultOn,
    };
  }

  private async subjectBuckets(): Promise<Map<string, Record<Tier, number>>> {
    const rows = await this.questionsService.getGamePlayableCounts();
    const map = new Map<string, Record<Tier, number>>();
    for (const r of rows) {
      const b = map.get(r.subject) ?? { easy: 0, medium: 0, hard: 0 };
      if (TIERS.includes(r.difficulty as Tier))
        b[r.difficulty as Tier] += r.count;
      map.set(r.subject, b);
    }
    return map;
  }

  /** Playable questions a subject needs: one per slot, plus one spare if Skip is on. */
  private neededFor(s: ScholarSettings): number {
    return s.questionsPerGame + (s.lifelines.skip ? 1 : 0);
  }

  private canHost(b: Record<Tier, number>, s: ScholarSettings): boolean {
    const total = b.easy + b.medium + b.hard;
    if (total < this.neededFor(s)) return false;
    return s.difficultyProgression
      ? planTiers(b, s.questionsPerGame) !== null
      : true;
  }

  // Subjects the student can actually pick: enough *playable* questions
  // (has an answer key + options) for a full game, and not switched off.
  async getScholarSubjects(): Promise<
    { subject: Subject; questionCount: number }[]
  > {
    const s = await this.settingsService.get();
    const buckets = await this.subjectBuckets();
    const out: { subject: Subject; questionCount: number }[] = [];
    for (const [subject, b] of buckets) {
      if (s.enabledSubjects && !s.enabledSubjects.includes(subject)) continue;
      if (!this.canHost(b, s)) continue;
      out.push({
        subject: subject as Subject,
        questionCount: b.easy + b.medium + b.hard,
      });
    }
    return out.sort((x, y) => x.subject.localeCompare(y.subject));
  }

  // Admin view: every subject, why it can/can't host a game.
  async getSubjectAvailability() {
    const s = await this.settingsService.get();
    const buckets = await this.subjectBuckets();
    return [...buckets.entries()]
      .map(([subject, b]) => ({
        subject,
        easy: b.easy,
        medium: b.medium,
        hard: b.hard,
        total: b.easy + b.medium + b.hard,
        playable: this.canHost(b, s),
        enabled: !s.enabledSubjects || s.enabledSubjects.includes(subject),
        needed: this.neededFor(s),
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject));
  }

  async getAdminOverview() {
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const row = await this.sessionRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'games')
      .addSelect('COUNT(DISTINCT s.userId)', 'players')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'won')`, 'jackpots')
      .addSelect('COALESCE(AVG(s.prizeWon), 0)', 'avgPrize')
      .addSelect('COALESCE(AVG(s.correctCount), 0)', 'avgCorrect')
      .where('s.gameSlug = :slug', { slug: SLUG })
      .andWhere('s.status != :ip', { ip: GameSessionStatus.IN_PROGRESS })
      .andWhere('s.createdAt >= :since', { since })
      .getRawOne();
    return {
      windowDays: 30,
      games: parseInt(row?.games ?? '0', 10),
      players: parseInt(row?.players ?? '0', 10),
      jackpots: parseInt(row?.jackpots ?? '0', 10),
      avgPrize: Math.round(parseFloat(row?.avgPrize ?? '0')),
      avgCorrect: Math.round(parseFloat(row?.avgCorrect ?? '0') * 10) / 10,
    };
  }

  /** Card stats for the admin Games dashboard (all-time, finished games only). */
  async getAdminStats() {
    const settings = await this.settingsService.get();
    const row = await this.sessionRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'plays')
      .addSelect('COUNT(DISTINCT s.userId)', 'players')
      .addSelect('COALESCE(AVG(s.prizeWon), 0)', 'avgScore')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'won')`, 'wins')
      .where('s.gameSlug = :slug', { slug: SLUG })
      .andWhere('s.status != :ip', { ip: GameSessionStatus.IN_PROGRESS })
      .getRawOne();
    const subjects = await this.getScholarSubjects();
    const content = subjects.reduce((n, s) => n + s.questionCount, 0);
    const plays = parseInt(row?.plays ?? '0', 10);
    return {
      settings,
      plays,
      players: parseInt(row?.players ?? '0', 10),
      avgScore: Math.round(parseFloat(row?.avgScore ?? '0')),
      winRate: plays
        ? Math.round((parseInt(row?.wins ?? '0', 10) / plays) * 100)
        : 0,
      content,
      ready: content >= settings.questionsPerGame,
    };
  }

  // ───────────────────────── START / RESUME ─────────────────────────

  async startScholarSession(
    userId: string,
    dto: StartScholarSessionDto,
  ): Promise<ScholarSessionView> {
    const s = await this.settingsService.get();
    if (s.status !== 'active') {
      throw new ServiceUnavailableException(
        'Who Wants to Be a Scholar is paused right now. Please check back soon.',
      );
    }
    if (s.enabledSubjects && !s.enabledSubjects.includes(dto.subject)) {
      throw new BadRequestException(
        `${dto.subject} isn't available for this game right now.`,
      );
    }

    const buckets = await this.subjectBuckets();
    const b = buckets.get(dto.subject) ?? { easy: 0, medium: 0, hard: 0 };
    if (!this.canHost(b, s)) {
      throw new BadRequestException(
        `Not enough ${dto.subject} questions available yet for a full game - check back soon.`,
      );
    }

    // Draw the whole game's questions up-front (escalating difficulty when
    // enabled), BEFORE touching any existing game, so a failure here can't
    // cost the player the game they already have.
    const ids = await this.drawQuestionIds(dto.subject, s, b);
    if (ids.length < s.questionsPerGame) {
      throw new BadRequestException(
        `Not enough ${dto.subject} questions available yet for a full game - check back soon.`,
      );
    }

    // One game at a time: settle any stale in-progress game properly
    // (it used to be flagged QUIT while keeping an un-guaranteed prize,
    // which leaked straight onto the leaderboard).
    const stale = await this.sessionRepo.find({
      where: { userId, gameSlug: SLUG, status: GameSessionStatus.IN_PROGRESS },
    });
    for (const old of stale) {
      await this.settleAbandoned(old.id);
    }

    const config: ScholarSessionConfig = {
      questionsPerGame: s.questionsPerGame,
      timePerQuestionSec: s.timePerQuestionSec,
      prizeLadder: s.prizeLadder,
      milestoneIndexes: s.milestoneIndexes,
      lifelines: s.lifelines,
      walkAwayPays: s.walkAwayPays,
      xpPrizeDivisor: s.xpPrizeDivisor,
      minXp: s.minXp,
    };

    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        userId,
        gameSlug: SLUG,
        subject: dto.subject,
        status: GameSessionStatus.IN_PROGRESS,
        questionIds: ids,
        currentIndex: 0,
        lifelinesUsed: {},
        fiftyFiftyRemoved: null,
        currentHints: null,
        config,
        questionStartedAt: new Date(Date.now() + QUESTION_CLOCK_DELAY_MS.start),
        answerLog: [],
        endReason: null,
        prizeWon: 0,
        correctCount: 0,
        xpEarned: 0,
      }),
    );

    return this.buildView(session);
  }

  private async drawQuestionIds(
    subject: string,
    s: ScholarSettings,
    b: Record<Tier, number>,
  ): Promise<string[]> {
    const total = s.questionsPerGame;
    if (!s.difficultyProgression) {
      return this.questionsService.pickGameQuestionIds({
        subject,
        limit: total,
      });
    }
    const plan = planTiers(b, total)!;
    const need: Record<Tier, number> = { easy: 0, medium: 0, hard: 0 };
    plan.forEach((t) => need[t]++);
    const picked: Record<Tier, string[]> = { easy: [], medium: [], hard: [] };
    for (const t of TIERS) {
      picked[t] = await this.questionsService.pickGameQuestionIds({
        subject,
        difficulty: t,
        limit: need[t],
      });
    }
    // Slot-by-slot so the game escalates; if a tier came back short (bank
    // changed between count and pick) top up from any other tier.
    const used = new Set<string>();
    const out: string[] = [];
    for (const t of plan) {
      let id = picked[t].shift();
      if (!id) {
        const donor = TIERS.find((x) => picked[x].length > 0);
        id = donor ? picked[donor].shift() : undefined;
      }
      if (id && !used.has(id)) {
        used.add(id);
        out.push(id);
      }
    }
    return out;
  }

  /** The student's unfinished game, if any (refresh / come-back). Times out stale ones. */
  async getActiveSession(userId: string): Promise<ScholarSessionView | null> {
    const session = await this.sessionRepo.findOne({
      where: { userId, gameSlug: SLUG, status: GameSessionStatus.IN_PROGRESS },
      order: { createdAt: 'DESC' },
    });
    if (!session) return null;
    const cfg = this.cfgOf(session);
    if (
      session.questionStartedAt &&
      hasTimedOut(session.questionStartedAt, cfg.timePerQuestionSec)
    ) {
      // The clock ran out while they were away — that is a timeout, not a free pause.
      await this.resolveTimeoutWhileAway(session.id);
      return null;
    }
    return this.buildView(session);
  }

  // ───────────────────────── ANSWER ─────────────────────────

  async submitAnswer(
    userId: string,
    sessionId: string,
    questionId: string,
    selectedLabel: string | null,
  ) {
    const result = await this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      const idx = session.currentIndex;
      if (session.questionIds[idx] !== questionId) {
        throw new BadRequestException('That is not the current question.');
      }
      const [q] = await this.questionsService.getGameQuestionsByIds([
        questionId,
      ]);
      if (!q)
        throw new BadRequestException('This question is no longer available.');

      const labels = (q.options ?? []).map((o) => o.label);
      const startedAt = session.questionStartedAt ?? new Date();
      const limit = cfg.timePerQuestionSec;
      const elapsedMs = Date.now() - startedAt.getTime();
      // selectedLabel === null is the client reporting "time's up". Only believe it
      // when the server clock agrees (2s of skew allowed) - otherwise it is a way to dodge a question.
      if (
        selectedLabel === null &&
        (limit <= 0 || elapsedMs < (limit - 2) * 1000)
      ) {
        throw new BadRequestException('There is still time left on the clock.');
      }
      // A late click (past the limit + network grace) is a timeout whatever it picked.
      const timedOut = selectedLabel === null || hasTimedOut(startedAt, limit);
      if (!timedOut && !labels.includes(selectedLabel as string)) {
        throw new BadRequestException(
          'That option does not exist for this question.',
        );
      }

      const correctLabel =
        await this.questionsService.getCorrectLabel(questionId);
      // A question whose answer key vanished mid-game is void: never punish the player for it.
      const isCorrect =
        !timedOut && (correctLabel === null || correctLabel === selectedLabel);

      const hints = session.currentHints ?? {};
      const entry: ScholarAnswerLogEntry = {
        index: idx,
        questionId,
        selectedLabel: timedOut ? null : selectedLabel,
        correctLabel,
        isCorrect,
        timedOut,
        timeTakenMs: Math.min(
          cfg.timePerQuestionSec > 0
            ? (cfg.timePerQuestionSec + 3) * 1000
            : Number.MAX_SAFE_INTEGER,
          Math.max(0, Date.now() - startedAt.getTime()),
        ),
        lifelines: hints.used ?? [],
        prizeAfter: 0,
        ...(hints.skipped?.length
          ? { skippedQuestionId: hints.skipped[0] }
          : {}),
      };

      let ended: { status: GameSessionStatus; reason: GameEndReason } | null =
        null;
      if (isCorrect) {
        session.correctCount += 1;
        session.prizeWon = cfg.prizeLadder[idx];
        entry.prizeAfter = session.prizeWon;
        if (idx >= cfg.questionsPerGame - 1) {
          ended = { status: GameSessionStatus.WON, reason: 'jackpot' };
        }
      } else {
        session.prizeWon = guaranteedPrize(
          cfg.prizeLadder,
          cfg.milestoneIndexes,
          idx,
        );
        entry.prizeAfter = session.prizeWon;
        ended = {
          status: GameSessionStatus.LOST,
          reason: timedOut ? 'timeout' : 'wrong',
        };
      }
      session.answerLog = [...session.answerLog, entry];

      if (ended) {
        this.markEnded(session, cfg, ended.status, ended.reason);
      } else {
        session.currentIndex = idx + 1;
        session.questionStartedAt = new Date(
          Date.now() + QUESTION_CLOCK_DELAY_MS.next,
        );
        session.currentHints = null;
        session.fiftyFiftyRemoved = null;
      }
      await em.save(session);
      return {
        session,
        cfg,
        isCorrect,
        timedOut,
        correctLabel,
        ended: !!ended,
      };
    });

    const { session, cfg } = result;
    if (result.ended) await this.awardXp(session);

    return {
      isCorrect: result.isCorrect,
      timedOut: result.timedOut,
      correctLabel: result.correctLabel,
      status: session.status,
      endReason: session.endReason,
      prizeWon: session.prizeWon,
      guaranteedPrize: guaranteedPrize(
        cfg.prizeLadder,
        cfg.milestoneIndexes,
        session.currentIndex,
      ),
      correctCount: session.correctCount,
      xpEarned: session.xpEarned,
      next: result.ended ? null : await this.buildView(session),
    };
  }

  // ───────────────────────── LIFELINES ─────────────────────────

  async useLifeline(
    userId: string,
    sessionId: string,
    lifeline: 'll50' | 'phone' | 'crowd' | 'skip',
  ) {
    return this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      if (!cfg.lifelines[lifeline]) {
        throw new BadRequestException(
          'That lifeline is not available in this game.',
        );
      }
      if (session.lifelinesUsed?.[lifeline]) {
        throw new BadRequestException('You have already used that lifeline.');
      }
      const startedAt = session.questionStartedAt ?? new Date();
      if (hasTimedOut(startedAt, cfg.timePerQuestionSec)) {
        throw new BadRequestException('Time is up for this question.');
      }

      const hints: ScholarCurrentHints = { ...(session.currentHints ?? {}) };
      const idx = session.currentIndex;
      const qid = session.questionIds[idx];

      if (lifeline === 'skip') {
        // Swap this slot's question for another of the same subject/difficulty —
        // the player keeps the same prize rung (skipping must never free-climb the ladder).
        const [cur] = await this.questionsService.getGameQuestionsByIds([qid]);
        const tier: Tier =
          (cur?.difficulty as Tier) ?? tierForIndex(idx, cfg.questionsPerGame);
        const exclude = [...session.questionIds, ...(hints.skipped ?? [])];
        let [replacement] = await this.questionsService.pickGameQuestionIds({
          subject: session.subject,
          difficulty: tier,
          limit: 1,
          excludeIds: exclude,
        });
        if (!replacement) {
          [replacement] = await this.questionsService.pickGameQuestionIds({
            subject: session.subject,
            limit: 1,
            excludeIds: exclude,
          });
        }
        if (!replacement) {
          // Nothing consumed: the lifeline stays available.
          throw new BadRequestException(
            'No replacement question is available right now.',
          );
        }
        const ids = [...session.questionIds];
        ids[idx] = replacement;
        session.questionIds = ids;
        session.questionStartedAt = new Date(
          Date.now() + QUESTION_CLOCK_DELAY_MS.swap,
        ); // fresh clock, like the prototype
        session.currentHints = {
          used: [...(hints.used ?? []), 'skip'],
          skipped: [...(hints.skipped ?? []), qid],
        };
        session.fiftyFiftyRemoved = null;
        session.lifelinesUsed = { ...session.lifelinesUsed, skip: true };
        await em.save(session);
        return { lifeline, view: await this.buildView(session) };
      }

      const [q] = await this.questionsService.getGameQuestionsByIds([qid]);
      const correct = await this.questionsService.getCorrectLabel(qid);
      if (!q || !correct)
        throw new BadRequestException(
          'This lifeline cannot be used on this question.',
        );
      const labels = q.options.map((o) => o.label);

      if (lifeline === 'll50') {
        const removed = fiftyFifty(labels, correct);
        if (removed.length === 0) {
          throw new BadRequestException(
            '50:50 cannot be used on a question with so few options.',
          );
        }
        hints.removed = removed;
        session.fiftyFiftyRemoved = removed;
      } else if (lifeline === 'phone') {
        hints.phone = phoneHint(correct);
      } else {
        hints.crowd = audiencePoll(labels, correct, hints.removed ?? []);
      }
      hints.used = [...(hints.used ?? []), lifeline];
      session.currentHints = hints;
      session.lifelinesUsed = { ...session.lifelinesUsed, [lifeline]: true };
      await em.save(session);
      return { lifeline, view: await this.buildView(session) };
    });
  }

  // ───────────────────────── QUIT ─────────────────────────

  async quitSession(userId: string, sessionId: string) {
    const session = await this.locked(userId, sessionId, async (s, em) => {
      const cfg = this.cfgOf(s);
      s.prizeWon = walkAwayPrize(
        cfg.prizeLadder,
        cfg.milestoneIndexes,
        s.currentIndex,
        cfg.walkAwayPays,
      );
      this.markEnded(s, cfg, GameSessionStatus.QUIT, 'walked_away');
      await em.save(s);
      return s;
    });
    await this.awardXp(session);
    return { prizeWon: session.prizeWon, xpEarned: session.xpEarned };
  }

  // ───────────────────────── STATS / HISTORY ─────────────────────────

  async getMyScholarStats(userId: string) {
    const raw = await this.sessionRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'played')
      .addSelect('COALESCE(MAX(s.prizeWon), 0)', 'best')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'won')`, 'wins')
      .addSelect('COALESCE(SUM(s.prizeWon), 0)', 'totalPrize')
      .addSelect('COALESCE(SUM(s.correctCount), 0)', 'totalCorrect')
      .addSelect('COALESCE(SUM(s.xpEarned), 0)', 'totalXp')
      .where('s.userId = :userId', { userId })
      .andWhere('s.gameSlug = :slug', { slug: SLUG })
      .andWhere('s.status != :ip', { ip: GameSessionStatus.IN_PROGRESS })
      .getRawOne();

    const played = parseInt(raw?.played ?? '0', 10);
    const totalCorrect = parseInt(raw?.totalCorrect ?? '0', 10);
    const inProgress = await this.sessionRepo.count({
      where: { userId, gameSlug: SLUG, status: GameSessionStatus.IN_PROGRESS },
    });
    return {
      highestScore: parseInt(raw?.best ?? '0', 10),
      gamesPlayed: played,
      gamesWon: parseInt(raw?.wins ?? '0', 10),
      totalPrize: parseInt(raw?.totalPrize ?? '0', 10),
      totalCorrect,
      averageCorrect: played
        ? Math.round((totalCorrect / played) * 10) / 10
        : 0,
      totalXp: parseInt(raw?.totalXp ?? '0', 10),
      hasGameInProgress: inProgress > 0,
    };
  }

  /** One row per finished game — the dashboard overview's "games played" summary. */
  async getMyHistory(userId: string, page = 1, limit = 10) {
    const [rows, total] = await this.sessionRepo.findAndCount({
      where: {
        userId,
        gameSlug: SLUG,
        status: Not(GameSessionStatus.IN_PROGRESS),
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const items = rows.map((r) => this.toSummary(r));
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  /** Question-by-question breakdown of one finished game. */
  async getMySessionDetail(userId: string, sessionId: string) {
    const session = await this.sessionRepo.findOne({
      where: { id: sessionId },
    });
    if (!session) throw new NotFoundException('Game not found.');
    if (session.userId !== userId)
      throw new ForbiddenException('This is not your game.');
    if (session.status === GameSessionStatus.IN_PROGRESS) {
      throw new BadRequestException('Finish this game to see its summary.');
    }
    const log = session.answerLog ?? [];
    const questions = await this.questionsService.getGameQuestionsByIds(
      log.map((l) => l.questionId),
    );
    const byId = new Map(questions.map((q) => [q.id, q]));
    const cfg = this.cfgOf(session);
    return {
      ...this.toSummary(session),
      prizeLadder: cfg.prizeLadder,
      milestoneIndexes: cfg.milestoneIndexes,
      answers: log.map((l) => {
        const q = byId.get(l.questionId);
        return {
          index: l.index,
          questionText:
            q?.questionText ?? 'This question is no longer available.',
          options: (q?.options ?? []).map((o) => ({
            label: o.label,
            text: o.text,
          })),
          selectedLabel: l.selectedLabel,
          correctLabel: l.correctLabel,
          isCorrect: l.isCorrect,
          timedOut: l.timedOut,
          timeTakenSec: Math.round(l.timeTakenMs / 1000),
          lifelines: l.lifelines,
          skipped: !!l.skippedQuestionId,
          prizeAfter: l.prizeAfter,
        };
      }),
    };
  }

  private toSummary(r: GameSession) {
    const cfg = r.config;
    const log = r.answerLog ?? [];
    const lifelines = Object.entries(r.lifelinesUsed ?? {})
      .filter(([, v]) => v)
      .map(([k]) => k);
    const end = r.endedAt ?? null;
    return {
      id: r.id,
      subject: r.subject,
      status: r.status,
      endReason: r.endReason,
      prizeWon: r.prizeWon,
      correctCount: r.correctCount,
      questionsTotal: cfg?.questionsPerGame ?? r.questionIds.length,
      // Games played before per-question logging have no log: estimate from the tallies.
      questionsReached:
        log.length ||
        r.correctCount + (r.status === GameSessionStatus.LOST ? 1 : 0),
      xpEarned: r.xpEarned,
      lifelinesUsed: lifelines,
      durationSec: end
        ? Math.max(
            0,
            Math.round((end.getTime() - r.createdAt.getTime()) / 1000),
          )
        : null,
      playedAt: r.createdAt,
      endedAt: end,
    };
  }

  // MONTHLY LEADERBOARD (subscriber-incentive-eligible)
  //
  // Ranked by each player's BEST single-session prize this calendar
  // month, not cumulative XP from grinding - matches the product
  // decision that one great play should outrank many mediocre ones.
  // Total XP and games-played are shown as secondary context, not the
  // ranking key. The game itself is free for everyone; only players
  // with an active, non-FREE subscription are flagged eligible to
  // actually win the incentive, same conservative "genuinely active"
  // rule used for the study leaderboard and library access.
  async getMonthlyLeaderboard(params: {
    page: number;
    limit: number;
    currentUserId?: string;
  }) {
    const settings = await this.settingsService.get();
    if (!settings.leaderboardEnabled) {
      throw new ForbiddenException(
        'The leaderboard is switched off right now.',
      );
    }
    const { page, limit, currentUserId } = params;
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const periodResetsAt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
    );

    // Shared filter: this game, finished games only, this month.
    const base = () =>
      this.sessionRepo
        .createQueryBuilder('s')
        .innerJoin('users', 'u', 'u.id = s.userId')
        .where('s.gameSlug = :slug', { slug: SLUG })
        .andWhere('s.createdAt >= :monthStart', { monthStart })
        .andWhere('s.status != :inProgress', {
          inProgress: GameSessionStatus.IN_PROGRESS,
        });

    // Per-player rows, best prize first (userId breaks ties so pages never shuffle).
    const qb = () =>
      base()
        .groupBy('s.userId')
        .addGroupBy('u.firstName')
        .addGroupBy('u.lastName')
        .addGroupBy('u.avatarUrl')
        .select('s.userId', 'userId')
        .addSelect('MAX(s.prizeWon)', 'bestPrize')
        .addSelect('SUM(s.xpEarned)', 'totalXp')
        .addSelect('COUNT(*)', 'gamesPlayed')
        .addSelect('u.firstName', 'firstName')
        .addSelect('u.lastName', 'lastName')
        .addSelect('u.avatarUrl', 'avatarUrl')
        .orderBy('"bestPrize"', 'DESC')
        .addOrderBy('s.userId', 'ASC');

    // Total players: NOT built from qb(). That query is grouped and ordered by the
    // "bestPrize" alias, which a COUNT select doesn't have (Postgres 42703), and
    // grouping would return one row per player anyway.
    const totalRow = await base()
      .select('COUNT(DISTINCT s.userId)', 'count')
      .getRawOne();
    const total = parseInt(totalRow?.count ?? '0', 10);

    const rows = await qb()
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany();

    const eligibility = await this.getEligibilityMap(rows.map((r) => r.userId));

    const entries = rows.map((r, idx) => ({
      rank: (page - 1) * limit + idx + 1,
      userId: r.userId,
      name: `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim(),
      avatarUrl: r.avatarUrl ?? null,
      bestPrize: parseInt(r.bestPrize, 10) || 0,
      totalXp: parseInt(r.totalXp, 10) || 0,
      gamesPlayed: parseInt(r.gamesPlayed, 10) || 0,
      incentiveEligible: eligibility.get(r.userId) ?? false,
      isCurrentUser: r.userId === currentUserId,
    }));

    let currentUserEntry = entries.find((e) => e.isCurrentUser) ?? null;
    if (!currentUserEntry && currentUserId) {
      const mine = await qb()
        .andWhere('s.userId = :uid', { uid: currentUserId })
        .getRawOne();
      if (mine) {
        const rank = await qb()
          .andWhere('s.userId != :uid', { uid: currentUserId })
          .having('MAX(s.prizeWon) > :myBest', { myBest: mine.bestPrize })
          .getRawMany();
        const myEligibility = await this.getEligibilityMap([currentUserId]);
        currentUserEntry = {
          rank: rank.length + 1,
          userId: currentUserId,
          name: `${mine.firstName ?? ''} ${mine.lastName ?? ''}`.trim(),
          avatarUrl: mine.avatarUrl ?? null,
          bestPrize: parseInt(mine.bestPrize, 10) || 0,
          totalXp: parseInt(mine.totalXp, 10) || 0,
          gamesPlayed: parseInt(mine.gamesPlayed, 10) || 0,
          incentiveEligible: myEligibility.get(currentUserId) ?? false,
          isCurrentUser: true,
        };
      }
    }

    return {
      entries,
      currentUserEntry,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      periodResetsAt,
    };
  }

  // ───────────────────────── PRIVATE HELPERS ─────────────────────────

  private async getEligibilityMap(
    userIds: string[],
  ): Promise<Map<string, boolean>> {
    const map = new Map<string, boolean>();
    await Promise.all(
      userIds.map(async (userId) => {
        const sub =
          await this.subscriptionsService.getCurrentSubscription(userId);
        const eligible =
          !!sub && sub.isActive() && INCENTIVE_ELIGIBLE_TIERS.has(sub.tier);
        map.set(userId, eligible);
      }),
    );
    return map;
  }

  /** Session config, falling back to the original hard-coded rules for games that pre-date snapshots. */
  private cfgOf(session: GameSession): ScholarSessionConfig {
    if (session.config) return session.config;
    const d = DEFAULT_SCHOLAR_SETTINGS;
    return {
      questionsPerGame: d.questionsPerGame,
      timePerQuestionSec: d.timePerQuestionSec,
      prizeLadder: d.prizeLadder,
      milestoneIndexes: d.milestoneIndexes,
      lifelines: d.lifelines,
      walkAwayPays: d.walkAwayPays,
      xpPrizeDivisor: d.xpPrizeDivisor,
      minXp: d.minXp,
    };
  }

  /**
   * Runs `fn` on the player's in-progress session inside a transaction holding a
   * row lock, so a double-click or two tabs can't score the same question twice.
   */
  private async locked<T>(
    userId: string,
    sessionId: string,
    fn: (session: GameSession, em: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.sessionRepo.manager.transaction(async (em) => {
      const session = await em.getRepository(GameSession).findOne({
        where: { id: sessionId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!session) throw new NotFoundException('Game session not found.');
      if (session.userId !== userId)
        throw new ForbiddenException('This is not your game session.');
      if (session.status !== GameSessionStatus.IN_PROGRESS) {
        throw new BadRequestException('This game session has already ended.');
      }
      return fn(session, em);
    });
  }

  private markEnded(
    session: GameSession,
    cfg: ScholarSessionConfig,
    status: GameSessionStatus,
    reason: GameEndReason,
  ) {
    session.status = status;
    session.endReason = reason;
    session.endedAt = new Date();
    session.currentHints = null;
    // Abandoned games earn no XP (otherwise start-and-abandon would farm the minimum).
    session.xpEarned =
      reason === 'abandoned'
        ? 0
        : xpForPrize(session.prizeWon, cfg.xpPrizeDivisor, cfg.minXp);
  }

  private async awardXp(session: GameSession): Promise<void> {
    if (!session.xpEarned) return;
    try {
      const profile = await this.studentsService.findByUserId(session.userId);
      await this.studentsService.awardXp({
        studentProfileId: profile.id,
        xp: session.xpEarned,
        reason: 'game_scholar',
      });
    } catch {
      // No student profile: never block a game result over XP.
    }
  }

  private async settleAbandoned(sessionId: string): Promise<void> {
    await this.sessionRepo.manager.transaction(async (em) => {
      const s = await em.getRepository(GameSession).findOne({
        where: { id: sessionId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!s || s.status !== GameSessionStatus.IN_PROGRESS) return;
      const cfg = this.cfgOf(s);
      s.prizeWon = guaranteedPrize(
        cfg.prizeLadder,
        cfg.milestoneIndexes,
        s.currentIndex,
      );
      this.markEnded(s, cfg, GameSessionStatus.QUIT, 'abandoned');
      await em.save(s);
    });
  }

  private async resolveTimeoutWhileAway(sessionId: string): Promise<void> {
    const ended = await this.sessionRepo.manager.transaction(async (em) => {
      const s = await em.getRepository(GameSession).findOne({
        where: { id: sessionId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!s || s.status !== GameSessionStatus.IN_PROGRESS) return null;
      const cfg = this.cfgOf(s);
      const idx = s.currentIndex;
      const hints = s.currentHints ?? {};
      const correctLabel = await this.questionsService.getCorrectLabel(
        s.questionIds[idx],
      );
      s.prizeWon = guaranteedPrize(cfg.prizeLadder, cfg.milestoneIndexes, idx);
      s.answerLog = [
        ...(s.answerLog ?? []),
        {
          index: idx,
          questionId: s.questionIds[idx],
          selectedLabel: null,
          correctLabel,
          isCorrect: false,
          timedOut: true,
          timeTakenMs: cfg.timePerQuestionSec * 1000,
          lifelines: hints.used ?? [],
          prizeAfter: s.prizeWon,
          ...(hints.skipped?.length
            ? { skippedQuestionId: hints.skipped[0] }
            : {}),
        },
      ];
      this.markEnded(s, cfg, GameSessionStatus.LOST, 'timeout');
      await em.save(s);
      return s;
    });
    if (ended) await this.awardXp(ended);
  }

  private async buildView(session: GameSession): Promise<ScholarSessionView> {
    const cfg = this.cfgOf(session);
    let [q] = await this.questionsService.getGameQuestionsByIds([
      session.questionIds[session.currentIndex],
    ]);
    if (!q) {
      // The question was deleted/deactivated mid-game: quietly swap in another so the player isn't stranded.
      const [rep] = await this.questionsService.pickGameQuestionIds({
        subject: session.subject,
        limit: 1,
        excludeIds: session.questionIds,
      });
      if (!rep)
        throw new BadRequestException('This question is no longer available.');
      const ids = [...session.questionIds];
      ids[session.currentIndex] = rep;
      session.questionIds = ids;
      session.currentHints = null;
      session.fiftyFiftyRemoved = null;
      await this.sessionRepo.save(session);
      [q] = await this.questionsService.getGameQuestionsByIds([rep]);
    }
    const hints = session.currentHints
      ? {
          removed: session.currentHints.removed,
          phone: session.currentHints.phone,
          crowd: session.currentHints.crowd,
        }
      : null;
    const startedAt = session.questionStartedAt ?? new Date();
    return {
      sessionId: session.id,
      subject: session.subject,
      index: session.currentIndex,
      total: cfg.questionsPerGame,
      question: this.sanitizeQuestion(q),
      secondsRemaining: secondsRemaining(startedAt, cfg.timePerQuestionSec),
      timePerQuestionSec: cfg.timePerQuestionSec,
      currentPrize:
        session.currentIndex > 0
          ? cfg.prizeLadder[session.currentIndex - 1]
          : 0,
      guaranteedPrize: guaranteedPrize(
        cfg.prizeLadder,
        cfg.milestoneIndexes,
        session.currentIndex,
      ),
      config: cfg,
      lifelinesUsed: { ...(session.lifelinesUsed ?? {}) } as Record<
        string,
        boolean
      >,
      hints,
    };
  }

  private sanitizeQuestion(q: any): SafeGameQuestion {
    return {
      id: q.id,
      text: q.questionText,
      imageUrl: q.questionImageUrl,
      options: (q.options ?? [])
        .slice()
        .sort((a: any, b: any) => a.order - b.order)
        .map((o: any) => ({
          label: o.label,
          text: o.text,
          imageUrl: o.imageUrl,
        })),
      passage: q.passage
        ? {
            title: q.passage.title,
            instructions: q.passage.instructions,
            passageText: q.passage.passageText,
            passageImageUrl: q.passage.passageImageUrl,
          }
        : null,
    };
  }
}
