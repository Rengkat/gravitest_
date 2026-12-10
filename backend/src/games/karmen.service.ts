import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import { KarmenCase } from './entities/karmen-case.entity';
import { KarmenInterrogationQuestion } from './entities/karmen-interrogation.entity';
import { KarmenRegion } from './entities/karmen-region.entity';
import { KarmenArtifact } from './entities/karmen-artifact.entity';
import { KarmenWitness } from './entities/karmen-witness.entity';
import {
  KarmenAnswerLogEntry,
  KarmenEndReason,
  KarmenSession,
  KarmenSessionStatus,
} from './entities/karmen-session.entity';
import { KarmenSettingsService } from './karmen-settings.service';
import { StudentsService } from 'src/students/students.service';
import { SubscriptionsService } from 'src/subscriptions/subscriptions.service';
import { SubscriptionTier } from 'src/common/enums/enums';
import {
  CLUE_FIELDS,
  pickClueText,
  preferUnseen,
  ClueField,
  KARMEN_BEGIN_GRACE_MS,
  KarmenSettings,
  buildChoiceKeys,
  evaluateAchievements,
  fillTemplate,
  finalChaseWon,
  interrogationDue,
  isExpired,
  mergeKarmenSettings,
  normalRounds,
  planClueFields,
  sanitizeClueHtml,
  sanitizeSvg,
  scoreForCorrect,
  secondsLeft as clockSecondsLeft,
  shuffle,
  timeUpIsBelievable,
  xpForScore,
} from './karmen-rules';

const INCENTIVE_ELIGIBLE_TIERS = new Set([
  SubscriptionTier.BASIC,
  SubscriptionTier.STANDARD,
  SubscriptionTier.PREMIUM,
  SubscriptionTier.ENTERPRISE,
]);

/** The final chase has no map intro, so its clock starts just after the clue is handed out. */
const FINAL_CLOCK_DELAY_MS = 500;

export interface KarmenChoice {
  key: string;
  name: string;
}

export interface KarmenStateView {
  score: number;
  leads: number;
  streak: number;
  hintsLeft: number;
  achievements: string[]; // keys
  /** Round indexes whose artifact has been recovered (one per correct normal round). */
  unlockedArtifacts: number[];
  /** Region keys of the states already played this game (shaded on the map). */
  visited: string[];
}

interface ViewBase {
  sessionId: string;
  index: number; // 0-based state number
  total: number; // states per game, including the final chase
  zone: string;
  zoneName: string;
  clueField: ClueField;
  clueLabel: string;
  clueText: string; // fully templated, sanitised HTML
  choices: KarmenChoice[];
  hinted: boolean;
  state: KarmenStateView;
}

export interface KarmenRoundView extends ViewBase {
  kind: 'round';
  witness: { label: string; avatarSvg: string | null } | null;
  timerSeconds: number;
  secondsLeft: number; // = timerSeconds until the map intro closes (POST begin)
  clockStarted: boolean;
  interrogationReady: boolean;
  interrogationOpen: boolean;
}

export interface KarmenFinalView extends ViewBase {
  kind: 'final';
  clueIndex: number;
  clues: number;
  seconds: number; // whole-chase clock
  secondsLeft: number;
}

export type KarmenView = KarmenRoundView | KarmenFinalView;

interface RegionIndex {
  byKey: Map<string, KarmenRegion>;
  byName: Map<string, KarmenRegion>;
}

@Injectable()
export class KarmenService {
  constructor(
    @InjectRepository(KarmenCase) private readonly caseRepo: Repository<KarmenCase>,
    @InjectRepository(KarmenInterrogationQuestion) private readonly interrogationRepo: Repository<KarmenInterrogationQuestion>,
    @InjectRepository(KarmenRegion) private readonly regionRepo: Repository<KarmenRegion>,
    @InjectRepository(KarmenArtifact) private readonly artifactRepo: Repository<KarmenArtifact>,
    @InjectRepository(KarmenWitness) private readonly witnessRepo: Repository<KarmenWitness>,
    @InjectRepository(KarmenSession) private readonly sessionRepo: Repository<KarmenSession>,
    private readonly settingsService: KarmenSettingsService,
    private readonly studentsService: StudentsService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  // ═══════════════════════════ CONFIG / MAP ═══════════════════════════

  /** Everything the client needs to draw the game's chrome: theme text, rules, artifacts, who is playing. */
  async getPublicConfig(userId: string) {
    const s = await this.settingsService.get();
    const [player, artifacts, readiness] = await Promise.all([
      this.getPlayer(userId),
      this.artifactRepo.find({ where: { isActive: true }, order: { sortOrder: 'ASC', name: 'ASC' } }),
      this.getReadiness(s),
    ]);
    return {
      status: s.status,
      title: s.title,
      characterName: s.characterName,
      badge: s.badge,
      subtitle: s.subtitle,
      tagline: s.tagline,
      gameLength: s.gameLength,
      timerSeconds: s.timerSeconds,
      startLeads: s.startLeads,
      startHints: s.startHints,
      choicesPerQuestion: s.choicesPerQuestion,
      points: s.points,
      interrogationEvery: s.interrogationEvery,
      interrogationHintReward: s.interrogationHintReward,
      finalChase: s.finalChase,
      clueLabels: s.clueLabels,
      achievements: s.achievements.map((a) => ({ key: a.key, name: a.name, description: a.description })),
      mapIntroMs: s.mapIntroMs,
      revealMs: s.revealMs,
      leaderboardEnabled: s.leaderboardEnabled,
      soundDefaultOn: s.soundDefaultOn,
      map: s.map,
      artifacts: artifacts.slice(0, s.gameLength).map((a) => ({ name: a.name, iconSvg: sanitizeSvg(a.iconSvg) })),
      player,
      ready: readiness.ready,
      notReadyReason: readiness.reason,
    };
  }

  /** The map: every region's real boundary, drawn by the client. */
  async getMap() {
    const s = await this.settingsService.get();
    const regions = await this.regionRepo.find({ order: { name: 'ASC' } });
    return {
      viewBox: s.map.viewBox,
      zoneNames: s.map.zoneNames,
      regions: regions.map((r) => ({ key: r.key, name: r.name, zone: r.zone, d: r.path, cx: r.cx, cy: r.cy })),
    };
  }

  /** Can a full game be dealt right now? */
  async getReadiness(s?: KarmenSettings): Promise<{ ready: boolean; reason: string | null; playableCases: number; regions: number }> {
    const settings = s ?? (await this.settingsService.get());
    const regions = await this.regionRepo.find({ select: ['key'] });
    const keys = new Set(regions.map((r) => r.key));
    const cases = await this.caseRepo.find({ where: { isActive: true } });
    const playable = cases.filter((c) => c.regionKey && keys.has(c.regionKey)).length;
    let reason: string | null = null;
    if (settings.status !== 'active') reason = 'paused';
    else if (playable < settings.gameLength) reason = `Not enough locations yet (${playable} of ${settings.gameLength}).`;
    else if (keys.size < settings.choicesPerQuestion) reason = 'The map does not have enough regions for this many options.';
    return { ready: reason === null, reason, playableCases: playable, regions: keys.size };
  }

  private async getPlayer(userId: string): Promise<{ displayName: string; firstName: string }> {
    const row = await this.sessionRepo.manager
      .createQueryBuilder()
      .select('u.firstName', 'firstName')
      .addSelect('u.lastName', 'lastName')
      .from('users', 'u')
      .where('u.id = :id', { id: userId })
      .getRawOne();
    const first = (row?.firstName ?? '').trim();
    const last = (row?.lastName ?? '').trim();
    return { displayName: `${first} ${last}`.trim() || 'Detective', firstName: first || 'Detective' };
  }

  // ═══════════════════════════ START / RESUME ═══════════════════════════

  async startSession(userId: string): Promise<KarmenView> {
    const s = await this.settingsService.get();
    if (s.status !== 'active') {
      throw new ServiceUnavailableException(`${s.title} is taking a short break. Please check back soon.`);
    }
    const regions = await this.loadRegions();
    const cases = (await this.caseRepo.find({ where: { isActive: true } })).filter((c) => c.regionKey && regions.byKey.has(c.regionKey));
    if (cases.length < s.gameLength || regions.byKey.size < s.choicesPerQuestion) {
      throw new BadRequestException('Not enough locations are available yet. Check back soon.');
    }

    // Settle any unfinished game first (flagged abandoned, no XP: start-and-abandon can't farm it).
    const stale = await this.sessionRepo.find({ where: { userId, status: KarmenSessionStatus.IN_PROGRESS } });
    for (const old of stale) await this.settleAbandoned(old.id);

    // Variety: favour locations this player has not met in their last few games.
    const recent = await this.sessionRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 3,
      select: ['id', 'caseSequence'],
    });
    const seenIds = new Set(recent.flatMap((r) => r.caseSequence ?? []));
    // preferUnseen puts fresh cases first, so shuffle the chosen set to keep the order unpredictable.
    const caseSequence = shuffle(preferUnseen(cases, seenIds, s.gameLength).map((c) => c.id));
    const now = new Date();
    const session = this.sessionRepo.create({
      userId,
      status: KarmenSessionStatus.IN_PROGRESS,
      caseSequence,
      currentIndex: 0,
      score: 0,
      leads: s.startLeads,
      streak: 0,
      hintsLeft: s.startHints,
      interrogationsUsed: 0,
      interrogationReady: false,
      pendingInterrogationId: null,
      achievements: [],
      xpEarned: 0,
      config: s,
      phase: 'round',
      cluePlan: planClueFields(normalRounds(s)),
      roundIssuedAt: now,
      timerStartedAt: null,
      finalChase: null,
      interrogationOpen: false,
      usedInterrogationIds: [],
      answerLog: [],
      correctCount: 0,
      endReason: null,
      currentClue: null,
    });
    await this.issueQuestion(session, s, regions, now);
    const saved = await this.sessionRepo.save(session);
    return this.buildView(saved, s, regions);
  }

  /** The unfinished game to resume (refresh / coming back), or null. A clock that ran out while away is a timeout. */
  async getActiveSession(userId: string): Promise<KarmenView | null> {
    const session = await this.sessionRepo.findOne({
      where: { userId, status: KarmenSessionStatus.IN_PROGRESS },
      order: { createdAt: 'DESC' },
    });
    if (!session) return null;
    const cfg = this.cfgOf(session);
    if (!session.interrogationOpen && this.clockExpired(session, cfg, new Date())) {
      try {
        await this.submitAnswer(userId, session.id, null);
      } catch {
        /* resolved elsewhere */
      }
      const again = await this.sessionRepo.findOne({ where: { id: session.id } });
      if (!again || again.status !== KarmenSessionStatus.IN_PROGRESS) return null;
      return this.buildView(again, this.cfgOf(again), await this.loadRegions());
    }
    return this.buildView(session, cfg, await this.loadRegions());
  }

  /** The map intro closed: start the clue clock (idempotent). */
  async beginRound(userId: string, sessionId: string): Promise<{ secondsLeft: number }> {
    return this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      if (session.phase === 'round' && !session.timerStartedAt) {
        session.timerStartedAt = new Date();
        await em.save(session);
      }
      return { secondsLeft: this.currentSecondsLeft(session, cfg, new Date()) };
    });
  }

  // ═══════════════════════════ ANSWER ═══════════════════════════

  /** chosenKey === null reports that the countdown reached zero. */
  async submitAnswer(userId: string, sessionId: string, chosenKey: string | null) {
    const regions = await this.loadRegions();
    const outcome = await this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      if (session.interrogationOpen) throw new BadRequestException('Finish the interrogation first.');
      const now = new Date();
      const r =
        session.phase === 'final'
          ? await this.processFinalAnswer(session, cfg, regions, chosenKey, now)
          : await this.processRoundAnswer(session, cfg, regions, chosenKey, now);
      await em.save(session);
      return { ...r, cfg };
    });

    const { cfg, ...res } = outcome;
    const session = (await this.sessionRepo.findOne({ where: { id: sessionId } }))!;
    if (res.ended) await this.awardXp(session);
    const caseRow = await this.caseRepo.findOne({ where: { id: res.caseId } });
    const region = caseRow?.regionKey ? regions.byKey.get(caseRow.regionKey) : undefined;

    return {
      kind: res.kind,
      isCorrect: res.isCorrect,
      timedOut: res.timedOut,
      chosenKey: res.chosenKey,
      correct: caseRow
        ? {
            key: caseRow.regionKey,
            name: region?.name ?? caseRow.name,
            capital: caseRow.capital,
            slogan: caseRow.slogan,
            minerals: caseRow.minerals,
            notable: caseRow.notable,
            zone: caseRow.zone,
          }
        : null,
      points: res.points,
      streakBonus: res.streakBonus,
      secondsLeft: res.secondsLeft,
      newAchievements: res.newAchievements.map((k) => cfg.achievements.find((a) => a.key === k)).filter(Boolean),
      artifactIndex: res.artifactIndex,
      state: this.stateView(session),
      status: session.status,
      endReason: session.endReason,
      end: res.ended ? this.endSummary(session, cfg) : null,
      next: res.ended ? null : await this.buildView(session, cfg, regions),
    };
  }

  private async processRoundAnswer(
    session: KarmenSession,
    cfg: KarmenSettings,
    regions: RegionIndex,
    chosenKey: string | null,
    now: Date,
  ) {
    const idx = session.currentIndex;
    const caseRow = await this.caseRepo.findOneOrFail({ where: { id: session.caseSequence[idx] } });
    const startedAt = this.roundClockStart(session);
    const limit = cfg.timerSeconds;

    // A client may only claim "time's up" when the server's own clock agrees.
    if (chosenKey === null && !timeUpIsBelievable(startedAt, limit, now)) {
      throw new BadRequestException('There is still time left on the clock.');
    }
    const timedOut = chosenKey === null || isExpired(startedAt, limit, now);
    if (!timedOut && !session.currentClue?.choiceKeys.includes(chosenKey as string)) {
      throw new BadRequestException('That option is not available for this clue.');
    }

    const left = timedOut ? 0 : clockSecondsLeft(startedAt, limit, now);
    const isCorrect = !timedOut && chosenKey === caseRow.regionKey;
    let points = 0;
    let streakBonus = false;
    let newAchievements: string[] = [];
    let artifactIndex: number | null = null;

    if (isCorrect) {
      session.streak += 1;
      const sc = scoreForCorrect(cfg.points, left, session.streak);
      points = sc.points;
      streakBonus = sc.streakBonus;
      session.score += points;
      session.correctCount += 1;
      artifactIndex = idx;
      newAchievements = evaluateAchievements(cfg.achievements, { answer: { secondsLeft: left, streak: session.streak } }, session.achievements);
    } else {
      session.streak = 0;
      session.leads -= 1;
      // The prototype charges the penalty on a timeout only if the player still has leads left.
      const penalty = timedOut ? (session.leads > 0 ? cfg.points.timeoutPenalty : 0) : cfg.points.wrongPenalty;
      points = -penalty;
      session.score = Math.max(0, session.score + points);
    }
    session.achievements = [...session.achievements, ...newAchievements];
    this.log(session, {
      index: idx,
      phase: 'round',
      caseId: caseRow.id,
      regionKey: caseRow.regionKey as string,
      clueField: session.currentClue!.clueField,
      chosenKey: timedOut ? null : chosenKey,
      isCorrect,
      timedOut,
      skipped: false,
      secondsLeft: left,
      points,
    });

    let ended = false;
    if (session.leads <= 0) {
      ended = true;
      this.finish(session, cfg, KarmenSessionStatus.LOST, 'out_of_leads');
    } else {
      ended = await this.advance(session, cfg, regions, now, false);
    }
    return { kind: 'round' as const, isCorrect, timedOut, chosenKey: timedOut ? null : chosenKey, points, streakBonus, secondsLeft: left, newAchievements, artifactIndex, ended, caseId: caseRow.id };
  }

  private async processFinalAnswer(
    session: KarmenSession,
    cfg: KarmenSettings,
    regions: RegionIndex,
    chosenKey: string | null,
    now: Date,
  ) {
    const f = session.finalChase;
    if (!f) throw new BadRequestException('No final chase in progress.');
    const idx = session.currentIndex;
    const caseRow = await this.caseRepo.findOneOrFail({ where: { id: session.caseSequence[idx] } });
    const startedAt = new Date(f.startedAt);
    const seconds = cfg.finalChase.seconds;
    if (chosenKey === null && !timeUpIsBelievable(startedAt, seconds, now)) {
      throw new BadRequestException('There is still time left on the clock.');
    }
    const timedOut = chosenKey === null || isExpired(startedAt, seconds, now);
    if (!timedOut && !session.currentClue?.choiceKeys.includes(chosenKey as string)) {
      throw new BadRequestException('That option is not available for this clue.');
    }

    const left = timedOut ? 0 : clockSecondsLeft(startedAt, seconds, now);
    const isCorrect = !timedOut && chosenKey === caseRow.regionKey;
    let points = 0;
    if (isCorrect) {
      points = cfg.finalChase.pointsPerCorrect;
      session.score += points;
      session.correctCount += 1;
    }
    this.log(session, {
      index: idx,
      phase: 'final',
      caseId: caseRow.id,
      regionKey: caseRow.regionKey as string,
      clueField: session.currentClue!.clueField,
      chosenKey: timedOut ? null : chosenKey,
      isCorrect,
      timedOut,
      skipped: false,
      secondsLeft: left,
      points,
    });
    const correct = f.correct + (isCorrect ? 1 : 0);
    const nextIndex = f.index + 1;
    let ended = false;

    if (timedOut) {
      // The chase clock ran out: judged on how many clues were already cracked.
      session.finalChase = { ...f, correct };
      ended = true;
      this.endChase(session, cfg, finalChaseWon(correct, cfg.finalChase.clues, false, cfg.finalChase.passOnTimeout));
    } else if (nextIndex >= cfg.finalChase.clues) {
      session.finalChase = { ...f, correct, index: nextIndex };
      ended = true;
      this.endChase(session, cfg, finalChaseWon(correct, cfg.finalChase.clues, true, cfg.finalChase.passOnTimeout));
    } else {
      session.finalChase = { ...f, correct, index: nextIndex };
      session.currentClue = {
        clueField: f.clueFields[nextIndex],
        choiceKeys: buildChoiceKeys(caseRow.regionKey as string, this.decoyKeys(caseRow, regions), [...regions.byKey.keys()], cfg.choicesPerQuestion),
        hinted: false,
      };
    }
    return { kind: 'final' as const, isCorrect, timedOut, chosenKey: timedOut ? null : chosenKey, points, streakBonus: false, secondsLeft: left, newAchievements: [] as string[], artifactIndex: null as number | null, ended, caseId: caseRow.id };
  }

  private endChase(session: KarmenSession, cfg: KarmenSettings, won: boolean) {
    if (won) {
      const gained = evaluateAchievements(cfg.achievements, { won: true }, session.achievements);
      session.achievements = [...session.achievements, ...gained];
      this.finish(session, cfg, KarmenSessionStatus.WON, 'arrested');
    } else {
      this.finish(session, cfg, KarmenSessionStatus.LOST, 'chase_failed');
    }
  }

  // ═══════════════════════════ SKIP / HINT ═══════════════════════════

  async skipClue(userId: string, sessionId: string) {
    const regions = await this.loadRegions();
    const { session, cfg, ended } = await this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      if (session.phase !== 'round') throw new BadRequestException('There is no skipping the final chase.');
      if (session.interrogationOpen) throw new BadRequestException('Finish the interrogation first.');
      const idx = session.currentIndex;
      const caseRow = await this.caseRepo.findOneOrFail({ where: { id: session.caseSequence[idx] } });
      session.streak = 0;
      const before = session.score;
      session.score = Math.max(0, session.score - cfg.points.skipPenalty);
      this.log(session, {
        index: idx,
        phase: 'round',
        caseId: caseRow.id,
        regionKey: caseRow.regionKey as string,
        clueField: session.currentClue!.clueField,
        chosenKey: null,
        isCorrect: false,
        timedOut: false,
        skipped: true,
        secondsLeft: 0,
        points: session.score - before,
      });
      const ended = await this.advance(session, cfg, regions, new Date(), true);
      await em.save(session);
      return { session, cfg, ended };
    });
    if (ended) await this.awardXp(session);
    return {
      status: session.status,
      endReason: session.endReason,
      state: this.stateView(session),
      end: ended ? this.endSummary(session, cfg) : null,
      next: ended ? null : await this.buildView(session, cfg, regions),
    };
  }

  /** Reveals the current state's extra hint. A second look at the same clue's hint is free. */
  async useHint(userId: string, sessionId: string): Promise<{ hint: string; hintsLeft: number }> {
    return this.locked(userId, sessionId, async (session, em) => {
      if (session.interrogationOpen) throw new BadRequestException('Finish the interrogation first.');
      const caseRow = await this.caseRepo.findOne({ where: { id: session.caseSequence[session.currentIndex] } });
      if (!caseRow) throw new NotFoundException('Case not found.');
      const clue = session.currentClue;
      if (!clue?.hinted) {
        if (session.hintsLeft <= 0) throw new BadRequestException('No hints left this game.');
        session.hintsLeft -= 1;
        session.currentClue = { ...(clue as NonNullable<typeof clue>), hinted: true };
        await em.save(session);
      }
      return { hint: sanitizeClueHtml(caseRow.extraHint), hintsLeft: session.hintsLeft };
    });
  }

  // ═══════════════════════════ INTERROGATION ═══════════════════════════

  async getInterrogation(userId: string, sessionId: string) {
    return this.locked(userId, sessionId, async (session, em) => {
      if (!session.interrogationReady || !session.pendingInterrogationId) {
        throw new BadRequestException('No interrogation is available right now.');
      }
      const q = await this.interrogationRepo.findOne({ where: { id: session.pendingInterrogationId } });
      if (!q) throw new NotFoundException('Interrogation question not found.');
      if (!session.interrogationOpen) {
        session.interrogationOpen = true;
        await em.save(session);
      }
      return {
        question: q.question,
        options: q.options,
        witnessName: q.witnessName,
        witnessRole: q.witnessRole,
        witnessSvg: sanitizeSvg(q.witnessSvg),
      };
    });
  }

  async answerInterrogation(userId: string, sessionId: string, selectedIndex: number) {
    return this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      if (!session.interrogationReady || !session.pendingInterrogationId || !session.interrogationOpen) {
        throw new BadRequestException('No interrogation is open right now.');
      }
      const q = await this.interrogationRepo.findOne({ where: { id: session.pendingInterrogationId } });
      if (!q) throw new NotFoundException('Interrogation question not found.');
      if (selectedIndex >= q.options.length) throw new BadRequestException('That option does not exist.');

      const isCorrect = selectedIndex === q.correctIndex;
      if (isCorrect) session.hintsLeft += cfg.interrogationHintReward;
      session.usedInterrogationIds = [...session.usedInterrogationIds, q.id];
      session.interrogationsUsed += 1;
      session.interrogationReady = false;
      session.interrogationOpen = false;
      session.pendingInterrogationId = null;
      // As in the prototype, the clue clock restarts in full once the interrogation is over.
      session.timerStartedAt = new Date();
      await em.save(session);
      return {
        isCorrect,
        correctIndex: q.correctIndex,
        hintsLeft: session.hintsLeft,
        reward: isCorrect ? cfg.interrogationHintReward : 0,
        secondsLeft: cfg.timerSeconds,
      };
    });
  }

  // ═══════════════════════════ QUIT ═══════════════════════════

  async quitSession(userId: string, sessionId: string) {
    const { session, cfg } = await this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      this.finish(session, cfg, KarmenSessionStatus.QUIT, 'walked_away');
      await em.save(session);
      return { session, cfg };
    });
    await this.awardXp(session);
    return { score: session.score, xpEarned: session.xpEarned, end: this.endSummary(session, cfg) };
  }

  // ═══════════════════════════ STATS / HISTORY / LEADERBOARD ═══════════════════════════

  async getMyStats(userId: string) {
    const raw = await this.sessionRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'played')
      .addSelect('COALESCE(MAX(s.score), 0)', 'best')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'won')`, 'wins')
      .addSelect('COALESCE(SUM(s.xpEarned), 0)', 'totalXp')
      .where('s.userId = :userId', { userId })
      .andWhere('s.status != :ip', { ip: KarmenSessionStatus.IN_PROGRESS })
      .getRawOne();
    const inProgress = await this.sessionRepo.count({ where: { userId, status: KarmenSessionStatus.IN_PROGRESS } });
    return {
      highScore: parseInt(raw?.best ?? '0', 10),
      gamesPlayed: parseInt(raw?.played ?? '0', 10),
      gamesWon: parseInt(raw?.wins ?? '0', 10),
      totalXp: parseInt(raw?.totalXp ?? '0', 10),
      hasGameInProgress: inProgress > 0,
    };
  }

  /** One summary row per finished game (the dashboard overview). */
  async getMyHistory(userId: string, page = 1, limit = 10) {
    const [rows, total] = await this.sessionRepo.findAndCount({
      where: { userId, status: Not(KarmenSessionStatus.IN_PROGRESS) },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const s = await this.settingsService.get();
    return { items: rows.map((r) => this.toSummary(r, s)), total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async getMySessionDetail(userId: string, sessionId: string) {
    const session = await this.sessionRepo.findOne({ where: { id: sessionId } });
    if (!session) throw new NotFoundException('Game not found.');
    if (session.userId !== userId) throw new ForbiddenException('This is not your game.');
    if (session.status === KarmenSessionStatus.IN_PROGRESS) throw new BadRequestException('Finish this game to see its summary.');
    const cfg = this.cfgOf(session);
    const ids = [...new Set(session.answerLog.map((l) => l.caseId))];
    const cases = ids.length ? await this.caseRepo.find({ where: { id: In(ids) } }) : [];
    const byId = new Map(cases.map((c) => [c.id, c]));
    const regions = await this.loadRegions();
    return {
      ...this.toSummary(session, cfg),
      answers: session.answerLog.map((l) => ({
        index: l.index,
        phase: l.phase,
        stateName: regions.byKey.get(l.regionKey)?.name ?? byId.get(l.caseId)?.name ?? 'Unknown',
        capital: byId.get(l.caseId)?.capital ?? null,
        chosenName: l.chosenKey ? (regions.byKey.get(l.chosenKey)?.name ?? l.chosenKey) : null,
        clueLabel: cfg.clueLabels[l.clueField],
        isCorrect: l.isCorrect,
        timedOut: l.timedOut,
        skipped: l.skipped,
        secondsLeft: l.secondsLeft,
        points: l.points,
      })),
    };
  }

  async getMonthlyLeaderboard(params: { page: number; limit: number; currentUserId?: string }) {
    const settings = await this.settingsService.get();
    if (!settings.leaderboardEnabled) throw new ForbiddenException('The leaderboard is switched off right now.');
    const { page, limit, currentUserId } = params;
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const periodResetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

    const base = () =>
      this.sessionRepo
        .createQueryBuilder('s')
        .innerJoin('users', 'u', 'u.id = s.userId')
        .where('s.createdAt >= :monthStart', { monthStart })
        .andWhere('s.status != :inProgress', { inProgress: KarmenSessionStatus.IN_PROGRESS });

    const qb = () =>
      base()
        .groupBy('s.userId')
        .addGroupBy('u.firstName')
        .addGroupBy('u.lastName')
        .addGroupBy('u.avatarUrl')
        .select('s.userId', 'userId')
        .addSelect('MAX(s.score)', 'bestScore')
        .addSelect('COUNT(*)', 'gamesPlayed')
        .addSelect('u.firstName', 'firstName')
        .addSelect('u.lastName', 'lastName')
        .addSelect('u.avatarUrl', 'avatarUrl')
        .orderBy('"bestScore"', 'DESC')
        .addOrderBy('s.userId', 'ASC');

    // The total is NOT built from qb(): that query is grouped and ordered by the
    // "bestScore" alias, which a COUNT select doesn't have (Postgres 42703).
    const totalRow = await base().select('COUNT(DISTINCT s.userId)', 'count').getRawOne();
    const total = parseInt(totalRow?.count ?? '0', 10);
    const rows = await qb()
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany();

    const eligibility = new Map<string, boolean>();
    await Promise.all(
      rows.map(async (r) => {
        const sub = await this.subscriptionsService.getCurrentSubscription(r.userId);
        eligibility.set(r.userId, !!sub && sub.isActive() && INCENTIVE_ELIGIBLE_TIERS.has(sub.tier));
      }),
    );
    const entries = rows.map((r, idx) => ({
      rank: (page - 1) * limit + idx + 1,
      userId: r.userId,
      name: `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim(),
      avatarUrl: r.avatarUrl ?? null,
      bestScore: parseInt(r.bestScore, 10) || 0,
      gamesPlayed: parseInt(r.gamesPlayed, 10) || 0,
      incentiveEligible: eligibility.get(r.userId) ?? false,
      isCurrentUser: r.userId === currentUserId,
    }));
    return { entries, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), periodResetsAt };
  }

  /** Real numbers for the admin games overview. */
  async getAdminStats() {
    const raw = await this.sessionRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'plays')
      .addSelect('COALESCE(AVG(s.score), 0)', 'avgScore')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'won')`, 'wins')
      .addSelect('COUNT(DISTINCT s.userId)', 'players')
      .where('s.status != :ip', { ip: KarmenSessionStatus.IN_PROGRESS })
      .getRawOne();
    const readiness = await this.getReadiness();
    const plays = parseInt(raw?.plays ?? '0', 10);
    return {
      plays,
      players: parseInt(raw?.players ?? '0', 10),
      avgScore: Math.round(parseFloat(raw?.avgScore ?? '0')),
      winRate: plays ? Math.round((parseInt(raw?.wins ?? '0', 10) / plays) * 100) : 0,
      content: readiness.playableCases,
      ready: readiness.ready,
    };
  }

  // ═══════════════════════════ INTERNALS ═══════════════════════════

  private cfgOf(session: KarmenSession): KarmenSettings {
    return session.config ?? mergeKarmenSettings(null);
  }

  private async loadRegions(): Promise<RegionIndex> {
    const list = await this.regionRepo.find();
    return {
      byKey: new Map(list.map((r) => [r.key, r])),
      byName: new Map(list.map((r) => [r.name.toLowerCase(), r])),
    };
  }

  private decoyKeys(caseRow: KarmenCase, regions: RegionIndex): string[] {
    return (caseRow.wrongAnswers ?? [])
      .map((n) => regions.byName.get(n.trim().toLowerCase())?.key)
      .filter((k): k is string => !!k);
  }

  /** The effective start of the clue's clock (a fallback if the client never reports that the intro closed). */
  private roundClockStart(session: KarmenSession): Date {
    if (session.timerStartedAt) return session.timerStartedAt;
    return new Date((session.roundIssuedAt ?? new Date()).getTime() + KARMEN_BEGIN_GRACE_MS);
  }

  private clockExpired(session: KarmenSession, cfg: KarmenSettings, now: Date): boolean {
    if (session.phase === 'final') {
      return !!session.finalChase && isExpired(new Date(session.finalChase.startedAt), cfg.finalChase.seconds, now);
    }
    return isExpired(this.roundClockStart(session), cfg.timerSeconds, now);
  }

  private currentSecondsLeft(session: KarmenSession, cfg: KarmenSettings, now: Date): number {
    if (session.phase === 'final' && session.finalChase) {
      return clockSecondsLeft(new Date(session.finalChase.startedAt), cfg.finalChase.seconds, now);
    }
    if (!session.timerStartedAt) return cfg.timerSeconds;
    return clockSecondsLeft(session.timerStartedAt, cfg.timerSeconds, now);
  }

  /** Deal the question for session.currentIndex (a normal round or the final chase). */
  private async issueQuestion(session: KarmenSession, cfg: KarmenSettings, regions: RegionIndex, now: Date) {
    const idx = session.currentIndex;
    const caseRow = await this.caseRepo.findOneOrFail({ where: { id: session.caseSequence[idx] } });
    const allKeys = [...regions.byKey.keys()];
    const choiceKeys = buildChoiceKeys(caseRow.regionKey as string, this.decoyKeys(caseRow, regions), allKeys, cfg.choicesPerQuestion);
    session.roundIssuedAt = now;
    session.timerStartedAt = null;
    session.interrogationReady = false;
    session.interrogationOpen = false;
    session.pendingInterrogationId = null;

    if (cfg.finalChase.enabled && idx === cfg.gameLength - 1) {
      const clueFields = shuffle(CLUE_FIELDS).slice(0, cfg.finalChase.clues);
      session.phase = 'final';
      session.finalChase = {
        clueFields,
        index: 0,
        correct: 0,
        startedAt: new Date(now.getTime() + FINAL_CLOCK_DELAY_MS).toISOString(),
      };
      session.currentClue = { clueField: clueFields[0], choiceKeys, hinted: false };
      return;
    }

    session.phase = 'round';
    session.finalChase = null;
    session.currentClue = { clueField: session.cluePlan[idx] ?? CLUE_FIELDS[idx % CLUE_FIELDS.length], choiceKeys, hinted: false };
    if (interrogationDue(idx, cfg.interrogationEvery, normalRounds(cfg))) {
      const q = await this.pickInterrogation(session);
      if (q) {
        session.interrogationReady = true;
        session.pendingInterrogationId = q.id;
      }
    }
  }

  private async pickInterrogation(session: KarmenSession): Promise<KarmenInterrogationQuestion | null> {
    const all = await this.interrogationRepo.find({ where: { isActive: true } });
    if (!all.length) return null;
    const unused = all.filter((q) => !session.usedInterrogationIds.includes(q.id));
    const pool = unused.length ? unused : all; // cycle once they have all been used
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /** Move to the next state. Returns true when the game ended. */
  private async advance(session: KarmenSession, cfg: KarmenSettings, regions: RegionIndex, now: Date, skipped: boolean): Promise<boolean> {
    const next = session.currentIndex + 1;
    if (next >= normalRounds(cfg)) {
      if (cfg.finalChase.enabled) {
        session.currentIndex = next;
        await this.issueQuestion(session, cfg, regions, now);
        return false;
      }
      // No final chase: finishing the last state wins, skipping it does not (prototype rule).
      if (skipped) {
        this.finish(session, cfg, KarmenSessionStatus.LOST, 'chase_failed');
      } else {
        const gained = evaluateAchievements(cfg.achievements, { won: true }, session.achievements);
        session.achievements = [...session.achievements, ...gained];
        this.finish(session, cfg, KarmenSessionStatus.WON, 'arrested');
      }
      return true;
    }
    session.currentIndex = next;
    await this.issueQuestion(session, cfg, regions, now);
    return false;
  }

  private log(session: KarmenSession, entry: KarmenAnswerLogEntry) {
    session.answerLog = [...session.answerLog, entry];
  }

  private finish(session: KarmenSession, cfg: KarmenSettings, status: KarmenSessionStatus, reason: KarmenEndReason) {
    session.status = status;
    session.endReason = reason;
    session.endedAt = new Date();
    session.interrogationOpen = false;
    session.interrogationReady = false;
    // Abandoned games earn no XP, so start-and-abandon can't farm the minimum.
    session.xpEarned = reason === 'abandoned' ? 0 : xpForScore(session.score, cfg.xpScoreDivisor, cfg.minXp);
  }

  private async awardXp(session: KarmenSession): Promise<void> {
    if (!session.xpEarned) return;
    try {
      const profile = await this.studentsService.findByUserId(session.userId);
      await this.studentsService.awardXp({ studentProfileId: profile.id, xp: session.xpEarned, reason: 'game_karmen' });
    } catch {
      // No student profile: never block a game result over XP.
    }
  }

  private async settleAbandoned(sessionId: string): Promise<void> {
    await this.sessionRepo.manager.transaction(async (em) => {
      const s = await em.getRepository(KarmenSession).findOne({ where: { id: sessionId }, lock: { mode: 'pessimistic_write' } });
      if (!s || s.status !== KarmenSessionStatus.IN_PROGRESS) return;
      this.finish(s, this.cfgOf(s), KarmenSessionStatus.QUIT, 'abandoned');
      await em.save(s);
    });
  }

  /** Runs `fn` on the player's in-progress session inside a transaction holding a row lock (no double-scoring). */
  private async locked<T>(userId: string, sessionId: string, fn: (session: KarmenSession, em: EntityManager) => Promise<T>): Promise<T> {
    return this.sessionRepo.manager.transaction(async (em) => {
      const session = await em.getRepository(KarmenSession).findOne({ where: { id: sessionId }, lock: { mode: 'pessimistic_write' } });
      if (!session) throw new NotFoundException('Game session not found.');
      if (session.userId !== userId) throw new ForbiddenException('This is not your game session.');
      if (session.status !== KarmenSessionStatus.IN_PROGRESS) throw new BadRequestException('This game session has already ended.');
      return fn(session, em);
    });
  }

  private stateView(session: KarmenSession): KarmenStateView {
    return {
      score: session.score,
      leads: session.leads,
      streak: session.streak,
      hintsLeft: session.hintsLeft,
      achievements: session.achievements,
      unlockedArtifacts: session.answerLog.filter((l) => l.phase === 'round' && l.isCorrect).map((l) => l.index),
      visited: [...new Set(session.answerLog.map((l) => l.regionKey))],
    };
  }

  private async buildView(session: KarmenSession, cfg: KarmenSettings, regions: RegionIndex): Promise<KarmenView> {
    const caseRow = await this.caseRepo.findOneOrFail({ where: { id: session.caseSequence[session.currentIndex] } });
    const clue = session.currentClue!;
    const main = (caseRow as unknown as Record<string, string>)[clue.clueField] ?? '';
    const raw = pickClueText(main, caseRow.clueVariants?.[clue.clueField], `${session.id}:${caseRow.id}:${clue.clueField}`);
    const isFinal = session.phase === 'final';
    const template = isFinal ? cfg.clueTemplates.final : cfg.clueTemplates.round;
    const zone = caseRow.zone as string;
    const base = {
      sessionId: session.id,
      index: session.currentIndex,
      total: cfg.gameLength,
      zone,
      zoneName: cfg.map.zoneNames[zone] ?? zone.toUpperCase(),
      clueField: clue.clueField,
      clueLabel: cfg.clueLabels[clue.clueField],
      // Only <strong>/<em>/<br> survive, so an admin-authored clue can't inject script.
      clueText: fillTemplate(template, sanitizeClueHtml(cfg.characterName), sanitizeClueHtml(raw)),
      choices: clue.choiceKeys.map((k) => ({ key: k, name: regions.byKey.get(k)?.name ?? k })),
      hinted: !!clue.hinted,
      state: this.stateView(session),
    };
    if (isFinal && session.finalChase) {
      return {
        ...base,
        kind: 'final',
        clueIndex: session.finalChase.index,
        clues: cfg.finalChase.clues,
        seconds: cfg.finalChase.seconds,
        secondsLeft: this.currentSecondsLeft(session, cfg, new Date()),
      };
    }
    const witnesses = await this.witnessRepo.find({ where: { isActive: true }, order: { sortOrder: 'ASC', label: 'ASC' } });
    const w = witnesses.length ? witnesses[session.currentIndex % witnesses.length] : null;
    return {
      ...base,
      kind: 'round',
      witness: w ? { label: w.label, avatarSvg: sanitizeSvg(w.avatarSvg) } : null,
      timerSeconds: cfg.timerSeconds,
      secondsLeft: this.currentSecondsLeft(session, cfg, new Date()),
      clockStarted: !!session.timerStartedAt,
      interrogationReady: session.interrogationReady,
      interrogationOpen: session.interrogationOpen,
    };
  }

  /** States cracked = normal rounds answered correctly, plus the final state when the chase was won. */
  private statesCracked(session: KarmenSession, cfg: KarmenSettings): number {
    const normal = session.answerLog.filter((l) => l.phase === 'round' && l.isCorrect).length;
    return normal + (session.status === KarmenSessionStatus.WON && cfg.finalChase.enabled ? 1 : 0);
  }

  private endSummary(session: KarmenSession, cfg: KarmenSettings) {
    return {
      won: session.status === KarmenSessionStatus.WON,
      reason: session.endReason,
      score: session.score,
      statesCracked: this.statesCracked(session, cfg),
      statesTotal: cfg.gameLength,
      leads: session.leads,
      startLeads: cfg.startLeads,
      xpEarned: session.xpEarned,
      durationSec: session.endedAt ? Math.max(0, Math.round((session.endedAt.getTime() - session.createdAt.getTime()) / 1000)) : 0,
      achievements: session.achievements
        .map((k) => cfg.achievements.find((a) => a.key === k))
        .filter(Boolean)
        .map((a) => ({ key: a!.key, name: a!.name, description: a!.description })),
    };
  }

  private toSummary(r: KarmenSession, fallback: KarmenSettings) {
    const c = r.config ?? fallback;
    const e = this.endSummary(r, c);
    return {
      id: r.id,
      status: r.status,
      endReason: r.endReason,
      score: r.score,
      statesCracked: e.statesCracked,
      statesTotal: c.gameLength,
      leadsLeft: r.leads,
      achievements: e.achievements.map((a) => a.name),
      xpEarned: r.xpEarned,
      durationSec: e.durationSec,
      playedAt: r.createdAt,
    };
  }
}
