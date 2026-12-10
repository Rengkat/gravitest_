import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AlgebraHeistEquation } from './entities/algebra-heist-equation.entity';
import { AlgebraHeistSession } from './entities/algebra-heist-session.entity';
import { AlgebraHeistSettingsService } from './algebra-heist-settings.service';
import { AlgebraHeistService, HEIST_COUNTS_KEY } from './algebra-heist.service';
import {
  HEIST_CLASSES,
  HEIST_CLASS_INFO,
  HeistClass,
  checkAlgebra,
  cleanEquationInput,
  equationKey,
  validateEquationInput,
} from './algebra-heist-rules';
import {
  BulkHeistEquationsDto,
  CreateHeistEquationDto,
  ListHeistEquationsQueryDto,
  UpdateHeistEquationDto,
} from './dto/algebra-heist.dto';
import { CacheService } from 'src/redis/cache.service';

const n = (v: unknown): number => {
  const x = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : 0;
  return Number.isFinite(x) ? x : 0;
};

@Injectable()
export class AlgebraHeistAdminService {
  constructor(
    @InjectRepository(AlgebraHeistEquation) private readonly eqRepo: Repository<AlgebraHeistEquation>,
    @InjectRepository(AlgebraHeistSession) private readonly sessionRepo: Repository<AlgebraHeistSession>,
    private readonly dataSource: DataSource,
    private readonly settings: AlgebraHeistSettingsService,
    private readonly heist: AlgebraHeistService,
    private readonly cache: CacheService,
  ) {}

  private async invalidate() {
    await this.cache.del(HEIST_COUNTS_KEY, 'games:overview:admin', 'games:overview:public');
  }

  // ── readiness / stats ────────────────────────────────────────────────────

  async readiness() {
    const cfg = await this.settings.get();
    const coverage = await this.heist.getClassCoverage(cfg);
    const totalActive = coverage.reduce((a, c) => a + c.active, 0);
    const need = cfg.roomCount * cfg.doorsPerRoom;
    const anyPlayable = coverage.some((c) => c.playable);
    const reason =
      cfg.status !== 'active' && cfg.status !== 'beta'
        ? 'paused'
        : !anyPlayable
          ? `No class has enough equations yet (a full game needs ${need}).`
          : null;
    return {
      ready: reason === null,
      reason,
      totalActive,
      classes: coverage.map((c) => ({ key: c.key, label: c.key, active: c.active, perRoom: c.perRoom, playable: c.playable })),
    };
  }

  stats() {
    return this.heist.getAdminStats();
  }

  // ── analytics ────────────────────────────────────────────────────────────

  async analytics(daysIn: number) {
    const days = Math.min(365, Math.max(1, daysIn || 30));
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (days - 1));
    const cfg = await this.settings.get();
    const finished = `s.status != 'in_progress' AND s."createdAt" >= $1`;

    const [k] = await this.dataSource.query(
      `SELECT COUNT(*) AS plays, COUNT(DISTINCT s."userId") AS players,
              COALESCE(AVG(s.score),0) AS avg_score,
              COALESCE(AVG(CASE WHEN s.status = 'won' THEN 1.0 ELSE 0 END),0) AS win_rate,
              COALESCE(AVG(LEAST(EXTRACT(EPOCH FROM (s."endedAt" - s."createdAt")), 3600)),0) AS avg_secs,
              COALESCE(SUM(s."doorsSolvedTotal"),0) AS doors, COALESCE(SUM(s."roomsCleared"),0) AS rooms,
              COALESCE(SUM(s.timeouts),0) AS timeouts, COALESCE(SUM(s."wrongTiles"),0) AS wrong,
              COALESCE(SUM(s."hintsUsed"),0) AS hints, COALESCE(SUM(s."xpEarned"),0) AS xp
         FROM algebra_heist_sessions s WHERE ${finished}`,
      [since],
    );
    const dailyRows: { d: string; plays: string; players: string }[] = await this.dataSource.query(
      `SELECT to_char(date_trunc('day', s."createdAt"), 'YYYY-MM-DD') AS d, COUNT(*) AS plays, COUNT(DISTINCT s."userId") AS players
         FROM algebra_heist_sessions s WHERE ${finished} GROUP BY 1`,
      [since],
    );
    const byDay = new Map(dailyRows.map((r) => [r.d, r]));
    const daily: { date: string; plays: number; players: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const r = byDay.get(key);
      daily.push({ date: key, plays: n(r?.plays), players: n(r?.players) });
    }

    const classRows: { c: string; plays: string; avg: string; win: string; rooms: string }[] = await this.dataSource.query(
      `SELECT s."classLevel" AS c, COUNT(*) AS plays, COALESCE(AVG(s.score),0) AS avg,
              COALESCE(AVG(CASE WHEN s.status = 'won' THEN 1.0 ELSE 0 END),0) AS win, COALESCE(AVG(s."roomsCleared"),0) AS rooms
         FROM algebra_heist_sessions s WHERE ${finished} GROUP BY s."classLevel"`,
      [since],
    );
    const classBy = new Map(classRows.map((r) => [r.c, r]));
    const byClass = HEIST_CLASSES.map((c) => {
      const r = classBy.get(c);
      return {
        classLevel: c,
        plays: n(r?.plays),
        avgScore: Math.round(n(r?.avg)),
        winRate: Math.round(n(r?.win) * 100),
        avgRoomsCleared: Math.round(n(r?.rooms) * 10) / 10,
      };
    });

    const roomRows: { room: number; reached: string; cleared: string }[] = await this.dataSource.query(
      `SELECT r AS room,
              COUNT(*) FILTER (WHERE s."roomIndex" + 1 >= r) AS reached,
              COUNT(*) FILTER (WHERE s."roomsCleared" >= r) AS cleared
         FROM generate_series(1, $2::int) r
         CROSS JOIN algebra_heist_sessions s
        WHERE ${finished}
        GROUP BY r ORDER BY r`,
      [since, cfg.roomCount],
    );
    const roomBy = new Map(roomRows.map((r) => [Number(r.room), r]));
    const byRoom = Array.from({ length: cfg.roomCount }, (_, i) => {
      const r = roomBy.get(i + 1);
      const reached = n(r?.reached);
      const cleared = n(r?.cleared);
      return { room: i + 1, reached, cleared, clearRate: reached ? Math.round((cleared / reached) * 100) : 0 };
    });

    const hard = await this.eqRepo
      .createQueryBuilder('e')
      .where('e.timesServed >= 5')
      .orderBy('e.timesSolved::float / e.timesServed', 'ASC')
      .limit(10)
      .getMany();

    return {
      days,
      kpis: {
        totalPlays: n(k.plays),
        uniquePlayers: n(k.players),
        avgScore: Math.round(n(k.avg_score)),
        completionRate: Math.round(n(k.win_rate) * 100),
        avgSessionSeconds: Math.round(n(k.avg_secs)),
        doorsSolved: n(k.doors),
        roomsCleared: n(k.rooms),
        timeouts: n(k.timeouts),
        wrongTiles: n(k.wrong),
        hintsUsed: n(k.hints),
        totalXpAwarded: n(k.xp),
      },
      daily,
      byClass,
      byRoom,
      hardest: hard.map((e) => ({
        id: e.id,
        classLevel: e.classLevel,
        room: e.room,
        equation: e.equation,
        served: e.timesServed,
        solved: e.timesSolved,
        solveRate: Math.round((e.timesSolved / Math.max(1, e.timesServed)) * 100),
      })),
    };
  }

  // ── equations ────────────────────────────────────────────────────────────

  async list(q: ListHeistEquationsQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const qb = this.eqRepo.createQueryBuilder('e');
    if (q.classLevel) qb.andWhere('e.classLevel = :c', { c: q.classLevel });
    if (q.room) qb.andWhere('e.room = :r', { r: q.room });
    if (q.isActive) qb.andWhere('e.isActive = :a', { a: q.isActive === 'true' });
    if (q.search?.trim()) qb.andWhere('e.equation ILIKE :s', { s: `%${q.search.trim().replace(/[%_]/g, '')}%` });
    const [items, total] = await qb
      .orderBy('e.classLevel', 'ASC')
      .addOrderBy('e.room', 'ASC')
      .addOrderBy('e.equation', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async get(id: string) {
    const e = await this.eqRepo.findOne({ where: { id } });
    if (!e) throw new NotFoundException('Equation not found.');
    return e;
  }

  private async assertUnique(classLevel: HeistClass, equation: string, selfId?: string) {
    const rows = await this.eqRepo.find({ where: { classLevel }, select: ['id', 'equation'] });
    const key = equationKey(equation);
    const clash = rows.find((r) => r.id !== selfId && equationKey(r.equation) === key);
    if (clash) throw new BadRequestException(`${classLevel} already has "${clash.equation}".`);
  }

  async create(dto: CreateHeistEquationDto) {
    const c = cleanEquationInput(dto);
    const problems = validateEquationInput(c);
    if (problems.length) throw new BadRequestException(problems);
    await this.assertUnique(c.classLevel, c.equation);
    const saved = await this.eqRepo.save(
      this.eqRepo.create({
        classLevel: c.classLevel,
        room: c.room,
        equation: c.equation,
        steps: c.steps,
        distractors: c.distractors,
        isActive: dto.isActive ?? true,
        seedKey: null,
      }),
    );
    await this.invalidate();
    return saved;
  }

  async update(id: string, dto: UpdateHeistEquationDto) {
    const e = await this.get(id);
    const merged = cleanEquationInput({
      equation: dto.equation ?? e.equation,
      steps: dto.steps ?? e.steps,
      distractors: dto.distractors ?? e.distractors,
    });
    const problems = validateEquationInput(merged);
    if (problems.length) throw new BadRequestException(problems);
    const classLevel = dto.classLevel ?? e.classLevel;
    if (classLevel !== e.classLevel || equationKey(merged.equation) !== equationKey(e.equation)) {
      await this.assertUnique(classLevel, merged.equation, id);
    }
    e.classLevel = classLevel;
    e.room = dto.room ?? e.room;
    e.equation = merged.equation;
    e.steps = merged.steps;
    e.distractors = merged.distractors;
    if (typeof dto.isActive === 'boolean') e.isActive = dto.isActive;
    const saved = await this.eqRepo.save(e);
    await this.invalidate();
    return saved;
  }

  /** Shipped equations and anything players have been dealt are retired (history stays intact); a never-served custom one is deleted. */
  async remove(id: string): Promise<{ deleted: boolean; deactivated: boolean }> {
    const e = await this.get(id);
    if (e.seedKey || e.timesServed > 0) {
      e.isActive = false;
      await this.eqRepo.save(e);
      await this.invalidate();
      return { deleted: false, deactivated: true };
    }
    await this.eqRepo.delete(id);
    await this.invalidate();
    return { deleted: true, deactivated: false };
  }

  async bulk(dto: BulkHeistEquationsDto) {
    const existing = new Map<string, Set<string>>();
    for (const c of HEIST_CLASSES) existing.set(c, new Set());
    for (const r of await this.eqRepo.find({ select: ['classLevel', 'equation'] })) existing.get(r.classLevel)?.add(equationKey(r.equation));

    let created = 0;
    let skipped = 0;
    const errors: { row: number; message: string }[] = [];
    for (let i = 0; i < dto.rows.length; i++) {
      const c = cleanEquationInput(dto.rows[i]);
      const problems = validateEquationInput(c);
      if (problems.length) {
        errors.push({ row: i + 1, message: problems.join(' ') });
        continue;
      }
      const seen = existing.get(c.classLevel)!;
      const key = equationKey(c.equation);
      if (seen.has(key)) {
        skipped++;
        continue;
      }
      await this.eqRepo.save(
        this.eqRepo.create({
          classLevel: c.classLevel,
          room: c.room,
          equation: c.equation,
          steps: c.steps,
          distractors: c.distractors,
          isActive: true,
          seedKey: null,
        }),
      );
      seen.add(key);
      created++;
    }
    if (created) await this.invalidate();
    return { created, skipped, errors };
  }

  check(equation: string, steps: string[]) {
    return checkAlgebra(equation.trim(), steps.map((s) => s.trim()));
  }

  /** Static class info for admin dropdowns. */
  classes() {
    return HEIST_CLASSES.map((k) => ({ key: k, ...HEIST_CLASS_INFO[k] }));
  }
}

