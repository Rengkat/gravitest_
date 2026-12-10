import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Not, Repository } from 'typeorm';
import { AlgebraHeistEquation } from './entities/algebra-heist-equation.entity';
import {
  AlgebraHeistSession,
  HeistEndReasonDb,
  HeistSessionStatus,
} from './entities/algebra-heist-session.entity';
import { AlgebraHeistSettingsService } from './algebra-heist-settings.service';
import {
  HEIST_CLASSES,
  HEIST_CLASS_INFO,
  HeistClass,
  HeistSettings,
  buildTileBank,
  dangerOf,
  doorTimeSec,
  isDoorExpired,
  isTimeoutBelievable,
  mergeHeistSettings,
  scoreForDoor,
  secondsLeftOf,
  selectEquations,
  xpForScore,
} from './algebra-heist-rules';
import { StudentsService } from 'src/students/students.service';
import { SubscriptionsService } from 'src/subscriptions/subscriptions.service';
import { SubscriptionTier } from 'src/common/enums/enums';
import { CacheService } from 'src/redis/cache.service';

const INCENTIVE_ELIGIBLE_TIERS = new Set([
  SubscriptionTier.BASIC,
  SubscriptionTier.STANDARD,
  SubscriptionTier.PREMIUM,
  SubscriptionTier.ENTERPRISE,
]);

/** How many of a player's last games count as "recently dealt" when picking equations. */
const RECENT_GAMES = 6;
export const HEIST_COUNTS_KEY = 'games:heist:config-counts';
const OVERVIEW_KEYS = ['games:overview:admin', 'games:overview:public'];

// ── view types (mirrors the contract) ─────────────────────────────────────

export interface HeistView {
  sessionId: string;
  classLevel: HeistClass;
  room: number;
  totalRooms: number;
  roomName: string;
  roomEmoji: string;
  doors: { index: number; state: 'solved' | 'active' | 'open' }[];
  currentDoor: number;
  equation: string;
  stepCount: number;
  slots: (string | null)[];
  tiles: string[];
  wrongTries: number;
  maxWrongTiles: number;
  timeLimitSec: number;
  secondsLeft: number;
  canSwitchDoor: boolean;
  hintsLeft: number;
  streak: number;
  score: number;
  timeouts: number;
  maxTimeouts: number;
  danger: number;
}

export interface HeistEndSummary {
  status: 'won' | 'lost' | 'quit';
  endReason: HeistEndReasonDb;
  classLevel: HeistClass;
  score: number;
  xpEarned: number;
  roomsCleared: number;
  doorsSolved: number;
  bestStreak: number;
  hintsUsed: number;
  durationSec: number;
  newBest: boolean;
}

export type HeistEvent = 'correct' | 'wrong' | 'timeout' | 'door_solved' | 'room_cleared' | 'escaped' | 'caught';

export interface HeistPlaceResponse {
  event: HeistEvent;
  slot: number;
  tile: string;
  view: HeistView | null;
  scoreDelta?: number;
  streak?: number;
  solvedDoor?: number;
  nextDoor?: number;
  roomCleared?: { room: number; bonus: number; nextRoomName: string | null; nextRoomEmoji: string | null };
  caughtReason?: 'wrong_tiles' | 'timeouts';
  end?: HeistEndSummary;
}

export interface HeistTimeoutResponse {
  event: 'timeout' | 'caught' | 'not_expired';
  view: HeistView | null;
  caughtReason?: 'timeouts';
  end?: HeistEndSummary;
}

const statusOf = (s: HeistSessionStatus): 'won' | 'lost' | 'quit' =>
  s === HeistSessionStatus.WON ? 'won' : s === HeistSessionStatus.LOST ? 'lost' : 'quit';

@Injectable()
export class AlgebraHeistService {
  constructor(
    @InjectRepository(AlgebraHeistSession) private readonly sessionRepo: Repository<AlgebraHeistSession>,
    @InjectRepository(AlgebraHeistEquation) private readonly eqRepo: Repository<AlgebraHeistEquation>,
    private readonly settings: AlgebraHeistSettingsService,
    private readonly studentsService: StudentsService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly cache: CacheService,
  ) {}

  // ═══════════════════════════ CONFIG ═══════════════════════════

  /** Active equation counts per class and room (cached: it is read on every visit to the game's page). */
  private async countsByClassRoom(): Promise<Record<string, Record<number, number>>> {
    return this.cache.wrap(HEIST_COUNTS_KEY, 60, async () => {
      const rows: { classLevel: string; room: string; n: string }[] = await this.eqRepo
        .createQueryBuilder('e')
        .select('e.classLevel', 'classLevel')
        .addSelect('e.room', 'room')
        .addSelect('COUNT(*)', 'n')
        .where('e.isActive = true')
        .groupBy('e.classLevel')
        .addGroupBy('e.room')
        .getRawMany();
      const out: Record<string, Record<number, number>> = {};
      for (const r of rows) (out[r.classLevel] ??= {})[parseInt(r.room, 10)] = parseInt(r.n, 10);
      return out;
    });
  }

  async getClassCoverage(cfg: HeistSettings) {
    const counts = await this.countsByClassRoom();
    const need = cfg.roomCount * cfg.doorsPerRoom;
    return HEIST_CLASSES.map((key) => {
      const perRoom = Array.from({ length: cfg.roomCount }, (_, i) => counts[key]?.[i + 1] ?? 0);
      const total = Object.values(counts[key] ?? {}).reduce((a, b) => a + b, 0);
      return { key, perRoom, active: total, playable: total >= need };
    });
  }

  async getPublicConfig(userId: string) {
    const cfg = await this.settings.get();
    const [coverage, player] = await Promise.all([this.getClassCoverage(cfg), this.getPlayer(userId)]);
    const classes = coverage.map((c) => ({
      key: c.key,
      label: c.key,
      description: HEIST_CLASS_INFO[c.key].description,
      difficulty: HEIST_CLASS_INFO[c.key].difficulty,
      equations: c.active,
      playable: c.playable,
    }));
    const anyPlayable = classes.some((c) => c.playable);
    const reason =
      cfg.status === 'maintenance' || cfg.status === 'disabled'
        ? 'paused'
        : !anyPlayable
          ? 'Not enough equations yet. Check back soon.'
          : null;
    return {
      status: cfg.status,
      title: cfg.title,
      tagline: cfg.tagline,
      roomCount: cfg.roomCount,
      doorsPerRoom: cfg.doorsPerRoom,
      rooms: cfg.rooms.slice(0, cfg.roomCount),
      classes,
      rules: {
        roomTimes: cfg.roomTimes.slice(0, cfg.roomCount),
        extraSecondsPerStep: cfg.extraSecondsPerStep,
        maxWrongTiles: cfg.maxWrongTiles,
        maxTimeouts: cfg.maxTimeouts,
        wrongTilePenaltySec: cfg.wrongTilePenaltySec,
        maxHints: cfg.maxHints,
        hintPenaltySec: cfg.hintPenaltySec,
      },
      scoring: cfg.scoring,
      leaderboardEnabled: cfg.leaderboardEnabled,
      soundDefaultOn: cfg.soundDefaultOn,
      player,
      ready: reason === null,
      notReadyReason: reason,
    };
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
    return { displayName: `${first} ${last}`.trim() || 'Runner', firstName: first || 'Runner' };
  }

  // ═══════════════════════════ START / RESUME ═══════════════════════════

  async startSession(userId: string, classLevel: HeistClass): Promise<HeistView> {
    const cfg = await this.settings.get();
    if (cfg.status !== 'active' && cfg.status !== 'beta') {
      throw new ServiceUnavailableException(`${cfg.title} is taking a short break. Please check back soon.`);
    }
    const all = await this.eqRepo.find({ where: { classLevel, isActive: true } });
    if (all.length < cfg.roomCount * cfg.doorsPerRoom) {
      throw new BadRequestException('Not enough equations for this class yet. Try another class or check back soon.');
    }

    // Settle any unfinished game first (flagged abandoned: no XP, so start-and-abandon can't farm it).
    const stale = await this.sessionRepo.find({ where: { userId, status: HeistSessionStatus.IN_PROGRESS } });
    for (const old of stale) await this.settleAbandoned(old.id);

    const recent = await this.sessionRepo.find({
      where: { userId },
      select: ['id', 'dealtIds'],
      order: { createdAt: 'DESC' },
      take: RECENT_GAMES,
    });
    const recentIds = new Set(recent.flatMap((r) => r.dealtIds ?? []));

    const now = new Date();
    const session = this.sessionRepo.create({
      userId,
      classLevel,
      status: HeistSessionStatus.IN_PROGRESS,
      config: cfg,
      roomIndex: 0,
      equationIds: [],
      doorsSolved: [],
      currentDoor: 0,
      slots: [],
      tiles: [],
      wrongTries: 0,
      doorStartedAt: now,
      doorLimitSec: 0,
      doorPenaltySec: 0,
      doorDirty: false,
      score: 0,
      streak: 0,
      bestStreak: 0,
      timeouts: 0,
      wrongTiles: 0,
      hintsUsed: 0,
      doorsSolvedTotal: 0,
      roomsCleared: 0,
      dealtIds: [],
      doorLog: [],
      endReason: null,
      xpEarned: 0,
      endedAt: null,
    });
    const roomEqs = this.dealRoom(session, cfg, all, recentIds);
    this.loadDoor(session, cfg, roomEqs, 0, now);
    const saved = await this.sessionRepo.save(session);
    await this.bumpServed(this.sessionRepo.manager, saved.equationIds);
    return this.buildView(saved, cfg, roomEqs[0], now);
  }

  /** The unfinished game to resume (refresh / coming back), or null. A clock that ran out while away counts. */
  async getActiveSession(userId: string): Promise<HeistView | null> {
    const found = await this.sessionRepo.findOne({
      where: { userId, status: HeistSessionStatus.IN_PROGRESS },
      order: { createdAt: 'DESC' },
    });
    if (!found) return null;
    const out = await this.locked(userId, found.id, async (session, em) => {
      const cfg = this.cfgOf(session);
      const now = new Date();
      const settled = await this.settleExpired(session, cfg, em, now);
      if (settled?.event === 'caught') return { view: null as HeistView | null, end: settled.end };
      return { view: await this.viewOf(session, cfg, em, now), end: undefined };
    });
    if (out.end) await this.afterFinish(userId, out.end.xpEarned);
    return out.view;
  }

  // ═══════════════════════════ PLAY ═══════════════════════════

  async selectDoor(userId: string, sessionId: string, door: number) {
    const res = await this.locked<{ view: HeistView | null; end?: HeistEndSummary }>(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      const now = new Date();
      const settled = await this.settleExpired(session, cfg, em, now);
      if (settled?.event === 'caught') return { view: null, end: settled.end };
      if (!this.canSwitch(session)) throw new BadRequestException('Finish or reset this door before switching.');
      if (!Number.isInteger(door) || door < 0 || door >= session.doorsSolved.length) throw new BadRequestException('That door does not exist.');
      if (session.doorsSolved[door]) throw new BadRequestException('That door is already open.');
      if (door !== session.currentDoor) {
        const eqs = await this.roomEquations(session, em);
        this.loadDoor(session, cfg, eqs, door, now);
        await em.save(session);
        return { view: await this.viewOf(session, cfg, em, now) };
      }
      return { view: await this.viewOf(session, cfg, em, now) };
    });
    if (res.end) await this.afterFinish(userId, res.end.xpEarned);
    return res;
  }

  async placeTile(userId: string, sessionId: string, slot: number, tile: string): Promise<HeistPlaceResponse> {
    const result = await this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      const now = new Date();

      const settled = await this.settleExpired(session, cfg, em, now);
      if (settled) {
        if (settled.event === 'caught') {
          return { event: 'caught', slot, tile, view: null, caughtReason: 'timeouts', end: settled.end } as HeistPlaceResponse;
        }
        return { event: 'timeout', slot, tile, view: await this.viewOf(session, cfg, em, now) } as HeistPlaceResponse;
      }

      if (!Number.isInteger(slot) || slot < 0 || slot >= session.slots.length) throw new BadRequestException('That slot does not exist.');
      if (session.slots[slot] !== null) throw new BadRequestException('That slot is already filled.');
      if (!session.tiles.includes(tile)) throw new BadRequestException('That tile is not in the bank.');

      const eqs = await this.roomEquations(session, em);
      const eq = eqs[session.currentDoor];

      // ── wrong tile ──
      if (eq.steps[slot] !== tile) {
        session.wrongTries += 1;
        session.wrongTiles += 1;
        session.streak = 0;
        session.doorDirty = true;
        session.doorPenaltySec += cfg.wrongTilePenaltySec;
        if (session.wrongTries >= cfg.maxWrongTiles) {
          this.logDoor(session, eq, false, now, cfg, false);
          await this.bumpFailed(em, eq.id);
          const end = await this.finish(session, cfg, em, HeistSessionStatus.LOST, 'caught_wrong_tiles', now);
          return { event: 'caught', slot, tile, view: null, caughtReason: 'wrong_tiles', end } as HeistPlaceResponse;
        }
        await em.save(session);
        return { event: 'wrong', slot, tile, view: this.buildView(session, cfg, eq, now) } as HeistPlaceResponse;
      }

      // ── correct tile ──
      session.slots = session.slots.map((s, i) => (i === slot ? tile : s));
      session.tiles = session.tiles.filter((t) => t !== tile);
      if (session.slots.some((s) => s === null)) {
        await em.save(session);
        return { event: 'correct', slot, tile, view: this.buildView(session, cfg, eq, now) } as HeistPlaceResponse;
      }

      // ── door solved ──
      const secondsLeft = secondsLeftOf(session.doorStartedAt ?? now, session.doorLimitSec, now, session.doorPenaltySec);
      const newStreak = session.doorDirty ? 0 : session.streak + 1;
      const delta = scoreForDoor(cfg, secondsLeft, newStreak);
      session.streak = newStreak;
      session.bestStreak = Math.max(session.bestStreak, newStreak);
      session.score += delta;
      session.doorsSolvedTotal += 1;
      const solvedDoor = session.currentDoor;
      session.doorsSolved = session.doorsSolved.map((s, i) => (i === solvedDoor ? true : s));
      this.logDoor(session, eq, true, now, cfg, false, delta, secondsLeft);
      await em.getRepository(AlgebraHeistEquation).increment({ id: eq.id }, 'timesSolved', 1);

      const nextDoor = session.doorsSolved.findIndex((s) => !s);
      if (nextDoor !== -1) {
        this.loadDoor(session, cfg, eqs, nextDoor, now);
        await em.save(session);
        return {
          event: 'door_solved',
          slot,
          tile,
          scoreDelta: delta,
          streak: newStreak,
          solvedDoor,
          nextDoor,
          view: await this.viewOf(session, cfg, em, now),
        } as HeistPlaceResponse;
      }

      // ── room cleared ──
      const bonus = cfg.scoring.roomClearBonus;
      session.score += bonus;
      session.roomsCleared += 1;
      const clearedRoom = session.roomIndex + 1;
      if (session.roomIndex + 1 >= cfg.roomCount) {
        const end = await this.finish(session, cfg, em, HeistSessionStatus.WON, 'escaped', now);
        return {
          event: 'escaped',
          slot,
          tile,
          scoreDelta: delta + bonus,
          streak: newStreak,
          solvedDoor,
          roomCleared: { room: clearedRoom, bonus, nextRoomName: null, nextRoomEmoji: null },
          view: null,
          end,
        } as HeistPlaceResponse;
      }
      session.roomIndex += 1;
      const pool = await em.getRepository(AlgebraHeistEquation).find({ where: { classLevel: session.classLevel, isActive: true } });
      const nextEqs = this.dealRoom(session, cfg, pool, new Set(session.dealtIds));
      this.loadDoor(session, cfg, nextEqs, 0, now);
      await em.save(session);
      await this.bumpServed(em, session.equationIds);
      const next = cfg.rooms[session.roomIndex];
      return {
        event: 'room_cleared',
        slot,
        tile,
        scoreDelta: delta + bonus,
        streak: newStreak,
        solvedDoor,
        nextDoor: 0,
        roomCleared: { room: clearedRoom, bonus, nextRoomName: next?.name ?? null, nextRoomEmoji: next?.emoji ?? null },
        view: this.buildView(session, cfg, nextEqs[0], now),
      } as HeistPlaceResponse;
    });
    if (result.end) await this.afterFinish(userId, result.end.xpEarned);
    return result;
  }

  async useHint(userId: string, sessionId: string) {
    const res = await this.locked<{ hint: string; hintsLeft: number; view: HeistView | null; end?: HeistEndSummary }>(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      const now = new Date();
      const settled = await this.settleExpired(session, cfg, em, now);
      if (settled?.event === 'caught') return { hint: '', hintsLeft: 0, view: null, end: settled.end };
      if (session.hintsUsed >= cfg.maxHints) throw new BadRequestException('No hints left in this game.');
      const eqs = await this.roomEquations(session, em);
      const eq = eqs[session.currentDoor];
      const next = session.slots.findIndex((s) => s === null);
      if (next === -1) throw new BadRequestException('Every step is already filled.');
      session.hintsUsed += 1;
      session.doorPenaltySec += cfg.hintPenaltySec;
      await em.save(session);
      return { hint: eq.steps[next], hintsLeft: cfg.maxHints - session.hintsUsed, view: this.buildView(session, cfg, eq, now) };
    });
    if (res.end) await this.afterFinish(userId, res.end.xpEarned);
    return res;
  }

  /** The client's clock reached 0:00. Only believed if the server's clock agrees (to within 1.5 s). */
  async timeout(userId: string, sessionId: string): Promise<HeistTimeoutResponse> {
    const result = await this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      const now = new Date();
      if (!session.doorStartedAt || !isTimeoutBelievable(session.doorStartedAt, session.doorLimitSec, now, session.doorPenaltySec)) {
        return { event: 'not_expired', view: await this.viewOf(session, cfg, em, now) } as HeistTimeoutResponse;
      }
      const r = await this.applyTimeout(session, cfg, em, now);
      return r.event === 'caught'
        ? ({ event: 'caught', view: null, caughtReason: 'timeouts', end: r.end } as HeistTimeoutResponse)
        : ({ event: 'timeout', view: await this.viewOf(session, cfg, em, now) } as HeistTimeoutResponse);
    });
    if (result.end) await this.afterFinish(userId, result.end.xpEarned);
    return result;
  }

  async quitSession(userId: string, sessionId: string) {
    const end = await this.locked(userId, sessionId, async (session, em) => {
      const cfg = this.cfgOf(session);
      return this.finish(session, cfg, em, HeistSessionStatus.QUIT, 'walked_away', new Date());
    });
    await this.afterFinish(userId, end.xpEarned);
    return { end };
  }

  // ═══════════════════════════ STATS / HISTORY / LEADERBOARD ═══════════════════════════

  async getMyStats(userId: string) {
    const raw = await this.sessionRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'played')
      .addSelect('COALESCE(MAX(s.score), 0)', 'best')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'won')`, 'wins')
      .addSelect('COALESCE(SUM(s.doorsSolvedTotal), 0)', 'doors')
      .addSelect('COALESCE(MAX(s.bestStreak), 0)', 'streak')
      .addSelect('COALESCE(SUM(s.xpEarned), 0)', 'xp')
      .where('s.userId = :userId', { userId })
      .andWhere('s.status != :ip', { ip: HeistSessionStatus.IN_PROGRESS })
      .getRawOne();
    const top = await this.sessionRepo
      .createQueryBuilder('s')
      .select('s.classLevel', 'classLevel')
      .where('s.userId = :userId', { userId })
      .andWhere('s.status != :ip', { ip: HeistSessionStatus.IN_PROGRESS })
      .orderBy('s.score', 'DESC')
      .limit(1)
      .getRawOne();
    return {
      gamesPlayed: parseInt(raw?.played ?? '0', 10),
      gamesWon: parseInt(raw?.wins ?? '0', 10),
      bestScore: parseInt(raw?.best ?? '0', 10),
      doorsSolved: parseInt(raw?.doors ?? '0', 10),
      bestStreak: parseInt(raw?.streak ?? '0', 10),
      totalXp: parseInt(raw?.xp ?? '0', 10),
      bestClass: (top?.classLevel as HeistClass | undefined) ?? null,
    };
  }

  async getMyHistory(userId: string, page = 1, limit = 10) {
    const [rows, total] = await this.sessionRepo.findAndCount({
      where: { userId, status: Not(HeistSessionStatus.IN_PROGRESS) },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      items: rows.map((r) => ({
        id: r.id,
        classLevel: r.classLevel,
        status: statusOf(r.status),
        endReason: r.endReason ?? 'abandoned',
        score: r.score,
        roomsCleared: r.roomsCleared,
        doorsSolved: r.doorsSolvedTotal,
        bestStreak: r.bestStreak,
        xpEarned: r.xpEarned,
        durationSec: this.durationOf(r),
        playedAt: (r.endedAt ?? r.createdAt).toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getMonthlyLeaderboard(params: { page: number; limit: number; currentUserId?: string }) {
    const settings = await this.settings.get();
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
        .andWhere('s.status != :inProgress', { inProgress: HeistSessionStatus.IN_PROGRESS });

    const totalRow = await base().select('COUNT(DISTINCT s.userId)', 'count').getRawOne();
    const total = parseInt(totalRow?.count ?? '0', 10);
    const rows = await base()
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
      .addOrderBy('s.userId', 'ASC')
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

  /** Real numbers for the admin games page. */
  async getAdminStats() {
    const raw = await this.sessionRepo
      .createQueryBuilder('s')
      .select('COUNT(*)', 'plays')
      .addSelect('COALESCE(AVG(s.score), 0)', 'avgScore')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'won')`, 'wins')
      .addSelect('COUNT(DISTINCT s.userId)', 'players')
      .where('s.status != :ip', { ip: HeistSessionStatus.IN_PROGRESS })
      .getRawOne();
    const cfg = await this.settings.get();
    const coverage = await this.getClassCoverage(cfg);
    const content = coverage.reduce((a, c) => a + c.active, 0);
    const plays = parseInt(raw?.plays ?? '0', 10);
    return {
      plays,
      players: parseInt(raw?.players ?? '0', 10),
      avgScore: Math.round(parseFloat(raw?.avgScore ?? '0')),
      winRate: plays ? Math.round((parseInt(raw?.wins ?? '0', 10) / plays) * 100) : 0,
      content,
      ready: cfg.status === 'active' && coverage.some((c) => c.playable),
    };
  }

  // ═══════════════════════════ INTERNALS ═══════════════════════════

  private cfgOf(session: AlgebraHeistSession): HeistSettings {
    return session.config ?? mergeHeistSettings(null);
  }

  private durationOf(s: AlgebraHeistSession): number {
    const end = s.endedAt ?? s.updatedAt ?? new Date();
    return Math.max(0, Math.round((end.getTime() - s.createdAt.getTime()) / 1000));
  }

  private canSwitch(session: AlgebraHeistSession): boolean {
    return (
      session.slots.every((s) => s === null) &&
      session.wrongTries === 0 &&
      session.doorsSolved.some((solved, i) => !solved && i !== session.currentDoor)
    );
  }

  /** Deal the doors of session.roomIndex: distinct equations, unseen-first, topped up from nearby rooms. */
  private dealRoom(
    session: AlgebraHeistSession,
    cfg: HeistSettings,
    classPool: AlgebraHeistEquation[],
    recentIds: ReadonlySet<string>,
  ): AlgebraHeistEquation[] {
    const room = session.roomIndex + 1;
    const dealt = new Set(session.dealtIds);
    const free = classPool.filter((e) => !dealt.has(e.id));
    const picked = selectEquations(
      free.filter((e) => e.room === room),
      [],
      cfg.doorsPerRoom,
      recentIds,
    );
    for (let dist = 1; picked.length < cfg.doorsPerRoom && dist <= 8; dist++) {
      const have = new Set(picked.map((p) => p.id));
      const near = free.filter((e) => Math.abs(e.room - room) === dist && !have.has(e.id));
      const keys = new Set(picked.map((p) => p.equation.toLowerCase().replace(/\s+/g, '')));
      const extra = selectEquations(
        near.filter((e) => !keys.has(e.equation.toLowerCase().replace(/\s+/g, ''))),
        [],
        cfg.doorsPerRoom - picked.length,
        recentIds,
      );
      picked.push(...extra);
    }
    if (picked.length < cfg.doorsPerRoom) {
      throw new BadRequestException('Not enough equations are available for this class right now.');
    }
    session.equationIds = picked.map((p) => p.id);
    session.doorsSolved = picked.map(() => false);
    session.dealtIds = [...session.dealtIds, ...session.equationIds];
    return picked;
  }

  /** Put the player in front of door `idx`: fresh tile bank, empty slots, fresh clock. */
  private loadDoor(session: AlgebraHeistSession, cfg: HeistSettings, eqs: AlgebraHeistEquation[], idx: number, now: Date) {
    const eq = eqs[idx];
    const others = eqs.filter((_, i) => i !== idx).map((e) => e.steps);
    session.currentDoor = idx;
    session.tiles = buildTileBank(eq.steps, eq.distractors, others, cfg.extraDecoys);
    session.slots = eq.steps.map(() => null);
    session.wrongTries = 0;
    session.doorDirty = false;
    session.doorStartedAt = now;
    session.doorPenaltySec = 0;
    session.doorLimitSec = doorTimeSec(cfg, session.roomIndex + 1, eq.steps.length);
  }

  private async roomEquations(session: AlgebraHeistSession, em: EntityManager): Promise<AlgebraHeistEquation[]> {
    const rows = await em.getRepository(AlgebraHeistEquation).find({ where: { id: In(session.equationIds) } });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ordered = session.equationIds.map((id) => byId.get(id));
    if (ordered.some((r) => !r)) throw new BadRequestException('An equation in this game was removed. Please start a new game.');
    return ordered as AlgebraHeistEquation[];
  }

  private async viewOf(session: AlgebraHeistSession, cfg: HeistSettings, em: EntityManager, now: Date): Promise<HeistView> {
    const eq = await em.getRepository(AlgebraHeistEquation).findOne({ where: { id: session.equationIds[session.currentDoor] } });
    if (!eq) throw new BadRequestException('An equation in this game was removed. Please start a new game.');
    return this.buildView(session, cfg, eq, now);
  }

  private buildView(session: AlgebraHeistSession, cfg: HeistSettings, eq: AlgebraHeistEquation, now: Date): HeistView {
    const room = cfg.rooms[session.roomIndex];
    return {
      sessionId: session.id,
      classLevel: session.classLevel,
      room: session.roomIndex + 1,
      totalRooms: cfg.roomCount,
      roomName: room?.name ?? `Room ${session.roomIndex + 1}`,
      roomEmoji: room?.emoji ?? '🚪',
      doors: session.doorsSolved.map((solved, index) => ({
        index,
        state: solved ? 'solved' : index === session.currentDoor ? 'active' : 'open',
      })),
      currentDoor: session.currentDoor,
      equation: eq.equation,
      stepCount: eq.steps.length,
      slots: session.slots,
      tiles: session.tiles,
      wrongTries: session.wrongTries,
      maxWrongTiles: cfg.maxWrongTiles,
      timeLimitSec: session.doorLimitSec,
      secondsLeft: secondsLeftOf(session.doorStartedAt ?? now, session.doorLimitSec, now, session.doorPenaltySec),
      canSwitchDoor: this.canSwitch(session),
      hintsLeft: Math.max(0, cfg.maxHints - session.hintsUsed),
      streak: session.streak,
      score: session.score,
      timeouts: session.timeouts,
      maxTimeouts: cfg.maxTimeouts,
      danger: dangerOf(cfg, session.timeouts, session.wrongTries),
    };
  }

  /** If the current door's clock has run out, apply the timeout. Returns what happened, or null. */
  private async settleExpired(
    session: AlgebraHeistSession,
    cfg: HeistSettings,
    em: EntityManager,
    now: Date,
  ): Promise<{ event: 'timeout' } | { event: 'caught'; end: HeistEndSummary } | null> {
    if (!session.doorStartedAt || !isDoorExpired(session.doorStartedAt, session.doorLimitSec, now, session.doorPenaltySec)) return null;
    return this.applyTimeout(session, cfg, em, now);
  }

  private async applyTimeout(
    session: AlgebraHeistSession,
    cfg: HeistSettings,
    em: EntityManager,
    now: Date,
  ): Promise<{ event: 'timeout' } | { event: 'caught'; end: HeistEndSummary }> {
    const eqs = await this.roomEquations(session, em);
    const eq = eqs[session.currentDoor];
    session.timeouts += 1;
    session.streak = 0;
    this.logDoor(session, eq, false, now, cfg, true);
    await this.bumpFailed(em, eq.id);
    if (session.timeouts >= cfg.maxTimeouts) {
      const end = await this.finish(session, cfg, em, HeistSessionStatus.LOST, 'caught_timeouts', now);
      return { event: 'caught', end };
    }
    // The door is re-dealt: fresh shuffle, fresh clock, and this solve will not extend the streak.
    this.loadDoor(session, cfg, eqs, session.currentDoor, now);
    session.doorDirty = true;
    await em.save(session);
    return { event: 'timeout' };
  }

  private logDoor(
    session: AlgebraHeistSession,
    eq: AlgebraHeistEquation,
    solved: boolean,
    now: Date,
    cfg: HeistSettings,
    timedOut: boolean,
    points = 0,
    secondsLeft?: number,
  ) {
    const left = secondsLeft ?? secondsLeftOf(session.doorStartedAt ?? now, session.doorLimitSec, now, session.doorPenaltySec);
    session.doorLog = [
      ...session.doorLog,
      {
        room: session.roomIndex + 1,
        door: session.currentDoor,
        equationId: eq.id,
        solved,
        wrongTiles: session.wrongTries,
        timedOut,
        secondsLeft: left,
        points,
      },
    ];
    void cfg;
  }

  private async bumpServed(em: EntityManager, ids: string[]) {
    if (!ids.length) return;
    await em.getRepository(AlgebraHeistEquation).increment({ id: In(ids) }, 'timesServed', 1);
  }

  private async bumpFailed(em: EntityManager, id: string) {
    await em.getRepository(AlgebraHeistEquation).increment({ id }, 'timesFailed', 1);
  }

  /** Close the game, compute XP and the end summary (XP is awarded by the caller after the transaction). */
  private async finish(
    session: AlgebraHeistSession,
    cfg: HeistSettings,
    em: EntityManager,
    status: HeistSessionStatus,
    reason: HeistEndReasonDb,
    now: Date,
  ): Promise<HeistEndSummary> {
    const prev = await em
      .getRepository(AlgebraHeistSession)
      .createQueryBuilder('s')
      .select('COALESCE(MAX(s.score), 0)', 'best')
      .where('s.userId = :u', { u: session.userId })
      .andWhere('s.id != :id', { id: session.id })
      .andWhere('s.status != :ip', { ip: HeistSessionStatus.IN_PROGRESS })
      .getRawOne();
    const previousBest = parseInt(prev?.best ?? '0', 10);
    session.status = status;
    session.endReason = reason;
    session.endedAt = now;
    session.xpEarned = reason === 'abandoned' ? 0 : xpForScore(cfg, session.score, session.doorsSolvedTotal);
    await em.save(session);
    return {
      status: statusOf(status),
      endReason: reason,
      classLevel: session.classLevel,
      score: session.score,
      xpEarned: session.xpEarned,
      roomsCleared: session.roomsCleared,
      doorsSolved: session.doorsSolvedTotal,
      bestStreak: session.bestStreak,
      hintsUsed: session.hintsUsed,
      durationSec: this.durationOf(session),
      newBest: session.score > 0 && session.score > previousBest,
    };
  }

  /** XP + cache invalidation once a game has ended (outside the row-locked transaction). */
  private async afterFinish(userId: string, xp: number): Promise<void> {
    if (xp > 0) {
      try {
        const profile = await this.studentsService.findByUserId(userId);
        await this.studentsService.awardXp({ studentProfileId: profile.id, xp, reason: 'game_algebra_heist' });
      } catch {
        // No student profile (e.g. an admin testing): never block a game result over XP.
      }
    }
    await this.cache.del(...OVERVIEW_KEYS);
  }

  private async settleAbandoned(sessionId: string): Promise<void> {
    await this.sessionRepo.manager.transaction(async (em) => {
      const s = await em.getRepository(AlgebraHeistSession).findOne({ where: { id: sessionId }, lock: { mode: 'pessimistic_write' } });
      if (!s || s.status !== HeistSessionStatus.IN_PROGRESS) return;
      await this.finish(s, this.cfgOf(s), em, HeistSessionStatus.QUIT, 'abandoned', new Date());
    });
  }

  /** Runs `fn` on the player's in-progress session in a transaction holding a row lock (no double-scoring). */
  private async locked<T>(userId: string, sessionId: string, fn: (session: AlgebraHeistSession, em: EntityManager) => Promise<T>): Promise<T> {
    return this.sessionRepo.manager.transaction(async (em) => {
      const session = await em.getRepository(AlgebraHeistSession).findOne({ where: { id: sessionId }, lock: { mode: 'pessimistic_write' } });
      if (!session) throw new NotFoundException('Game session not found.');
      if (session.userId !== userId) throw new ForbiddenException('This is not your game session.');
      if (session.status !== HeistSessionStatus.IN_PROGRESS) throw new BadRequestException('This game session has already ended.');
      return fn(session, em);
    });
  }
}
