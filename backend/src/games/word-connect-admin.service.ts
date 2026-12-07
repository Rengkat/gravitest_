import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Subject } from 'src/common/enums/enums';
import {
  WordConnectDifficulty,
  WordConnectPuzzle,
} from './entities/word-connect-puzzle.entity';
import {
  AutoLayoutDto,
  CreateWordConnectPuzzleDto,
  ListWordConnectPuzzlesQueryDto,
  UpdateWordConnectPuzzleDto,
  UpdateWordConnectSettingsDto,
} from './dto/word-connect.dto';
import { GameSettingsService } from './game-settings.service';
import { autoLayout, normalizeWord, validatePuzzleWords, WcPlacedWord } from './word-connect-layout';
import { wordConnectSubjectMeta } from './word-connect-subjects';

const num = (v: unknown): number => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : 0;
  return Number.isFinite(n) ? n : 0;
};

@Injectable()
export class WordConnectAdminService {
  constructor(
    @InjectRepository(WordConnectPuzzle)
    private readonly puzzleRepo: Repository<WordConnectPuzzle>,
    private readonly dataSource: DataSource,
    private readonly settings: GameSettingsService,
  ) {}

  // ── Puzzles ─────────────────────────────────────────────────────────────
  async listPuzzles(q: ListWordConnectPuzzlesQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const qb = this.puzzleRepo.createQueryBuilder('p');
    if (q.subjectKey) qb.andWhere('p.subjectKey = :sk', { sk: q.subjectKey });
    if (q.difficulty) qb.andWhere('p.difficulty = :df', { df: q.difficulty });
    if (q.isActive) qb.andWhere('p.isActive = :ia', { ia: q.isActive === 'true' });
    if (q.search?.trim()) {
      // Search inside the words/clues JSON as text.
      qb.andWhere('p.words::text ILIKE :s', { s: `%${q.search.trim().replace(/[%_]/g, '')}%` });
    }
    const [items, total] = await qb
      .orderBy('p.subjectKey', 'ASC')
      .addOrderBy('p.orderIndex', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async getPuzzle(id: string) {
    const p = await this.puzzleRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Puzzle not found.');
    return p;
  }

  private cleanWords(words: Array<Omit<WcPlacedWord, 'word'> & { word: string }>): WcPlacedWord[] {
    const cleaned = words.map((w) => ({
      word: normalizeWord(w.word),
      dir: w.dir,
      row: w.row,
      col: w.col,
      clue: (w.clue ?? '').trim(),
    }));
    const check = validatePuzzleWords(cleaned);
    if (check.errors.length) {
      throw new BadRequestException({ message: 'Puzzle is not valid.', errors: check.errors });
    }
    return cleaned;
  }

  async createPuzzle(dto: CreateWordConnectPuzzleDto) {
    const words = this.cleanWords(dto.words);
    const meta = wordConnectSubjectMeta(dto.subjectKey);
    const [{ max }] = await this.dataSource.query(
      `SELECT COALESCE(MAX("orderIndex"), 0) AS max FROM word_connect_puzzles WHERE "subjectKey" = $1`,
      [dto.subjectKey],
    );
    return this.puzzleRepo.save(
      this.puzzleRepo.create({
        subjectKey: dto.subjectKey,
        subjectName: meta.name,
        icon: meta.icon,
        color: meta.color,
        orderIndex: num(max) + 1,
        difficulty: dto.difficulty,
        words,
        isActive: dto.isActive ?? true,
        seedKey: null,
      }),
    );
  }

  async updatePuzzle(id: string, dto: UpdateWordConnectPuzzleDto) {
    const p = await this.getPuzzle(id);
    if (dto.words) p.words = this.cleanWords(dto.words);
    if (dto.difficulty) p.difficulty = dto.difficulty as WordConnectDifficulty;
    if (typeof dto.isActive === 'boolean') p.isActive = dto.isActive;
    if (dto.subjectKey && dto.subjectKey !== p.subjectKey) {
      const meta = wordConnectSubjectMeta(dto.subjectKey);
      p.subjectKey = dto.subjectKey;
      p.subjectName = meta.name;
      p.icon = meta.icon;
      p.color = meta.color;
    }
    return this.puzzleRepo.save(p);
  }

  /**
   * Shipped puzzles and anything players have already played are only
   * retired (so history stays intact and the seeder doesn't bring them back);
   * a brand-new, never-played admin puzzle is genuinely deleted.
   */
  async removePuzzle(id: string): Promise<{ deleted: boolean; deactivated: boolean }> {
    const p = await this.getPuzzle(id);
    if (p.seedKey || p.timesPlayed > 0) {
      p.isActive = false;
      await this.puzzleRepo.save(p);
      return { deleted: false, deactivated: true };
    }
    await this.puzzleRepo.delete(id);
    return { deleted: true, deactivated: false };
  }

  autoLayout(dto: AutoLayoutDto) {
    const words = dto.words.map((w) => ({ word: normalizeWord(w.word), clue: w.clue.trim() }));
    const result = autoLayout(words);
    const check = result.unplaced.length ? null : validatePuzzleWords(result.words);
    return { ...result, errors: check?.errors ?? [], warnings: check?.warnings ?? [] };
  }

  // ── Subject coverage ────────────────────────────────────────────────────
  async getSubjectCoverage() {
    const rows: Array<{
      subjectKey: string;
      total: string;
      active: string;
      easy: string;
      medium: string;
      hard: string;
      played: string;
      cleared: string;
    }> = await this.dataSource.query(`
      SELECT "subjectKey",
             COUNT(*) AS total,
             COUNT(*) FILTER (WHERE "isActive") AS active,
             COUNT(*) FILTER (WHERE "isActive" AND difficulty = 'easy') AS easy,
             COUNT(*) FILTER (WHERE "isActive" AND difficulty = 'medium') AS medium,
             COUNT(*) FILTER (WHERE "isActive" AND difficulty = 'hard') AS hard,
             COALESCE(SUM("timesPlayed"),0) AS played,
             COALESCE(SUM("timesCleared"),0) AS cleared
        FROM word_connect_puzzles GROUP BY "subjectKey" ORDER BY "subjectKey"`);
    const subjects = rows.map((r) => {
      const meta = wordConnectSubjectMeta(r.subjectKey);
      return {
        subjectKey: r.subjectKey,
        subjectName: meta.name,
        icon: meta.icon,
        total: num(r.total),
        active: num(r.active),
        easy: num(r.easy),
        medium: num(r.medium),
        hard: num(r.hard),
        timesPlayed: num(r.played),
        clearRate: num(r.played) ? Math.round((num(r.cleared) / num(r.played)) * 100) : 0,
      };
    });
    // Every real app subject, so admins can start content for any of them.
    const allSubjects = (Object.values(Subject) as string[])
      .map((key) => ({ key, name: wordConnectSubjectMeta(key).name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { subjects, allSubjects };
  }

  // ── Settings ────────────────────────────────────────────────────────────
  getSettings() {
    return this.settings.getWordConnect();
  }

  updateSettings(dto: UpdateWordConnectSettingsDto, adminId: string | null) {
    return this.settings.updateWordConnect(dto, adminId);
  }

  // ── Analytics (all from word_connect_sessions / puzzles) ────────────────
  async getAnalytics(days: number) {
    const d = Math.min(90, Math.max(1, Math.round(days) || 30));
    const since = new Date(Date.now() - d * 86400000);
    const played = `status != 'in_progress' AND "createdAt" >= $1`;

    const [k] = await this.dataSource.query(
      `SELECT COUNT(*) AS plays, COUNT(DISTINCT "userId") AS players,
              COALESCE(AVG(cash),0) AS avg_score,
              COALESCE(AVG(CASE WHEN status = 'completed' THEN 1.0 ELSE 0 END),0) AS completion,
              COALESCE(AVG(LEAST(EXTRACT(EPOCH FROM ("endedAt" - "createdAt")), 1800)),0) AS avg_secs,
              COALESCE(SUM("totalWordsSolved"),0) AS words, COALESCE(SUM("wordsMissed"),0) AS missed,
              COALESCE(SUM("wrongAttempts"),0) AS wrong, COALESCE(SUM(cash),0) AS cash,
              COALESCE(SUM("xpEarned"),0) AS xp, COALESCE(SUM("levelsCleared"),0) AS levels
         FROM word_connect_sessions WHERE ${played}`,
      [since],
    );

    const daily: { d: string; plays: string; players: string }[] = await this.dataSource.query(
      `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS d,
              COUNT(*) AS plays, COUNT(DISTINCT "userId") AS players
         FROM word_connect_sessions WHERE ${played} GROUP BY 1`,
      [since],
    );
    const byDay = new Map(daily.map((r) => [r.d, r]));
    const series: Array<{ date: string; plays: number; players: number }> = [];
    for (let i = d - 1; i >= 0; i--) {
      const day = new Date();
      day.setUTCDate(day.getUTCDate() - i);
      const key = day.toISOString().slice(0, 10);
      series.push({
        date: key,
        plays: num(byDay.get(key)?.plays),
        players: num(byDay.get(key)?.players),
      });
    }

    const bySubject: Array<Record<string, string>> = await this.dataSource.query(
      `SELECT "subjectKey", COUNT(*) AS plays, COALESCE(AVG(cash),0) AS avg_score,
              COALESCE(SUM("totalWordsSolved"),0) AS words,
              COALESCE(AVG(CASE WHEN status = 'completed' THEN 1.0 ELSE 0 END),0) AS completion
         FROM word_connect_sessions WHERE ${played}
        GROUP BY "subjectKey" ORDER BY COUNT(*) DESC`,
      [since],
    );

    const byDifficulty: Array<Record<string, string>> = await this.dataSource.query(`
      SELECT difficulty, COUNT(*) FILTER (WHERE "isActive") AS puzzles,
             COALESCE(SUM("timesPlayed"),0) AS played, COALESCE(SUM("timesCleared"),0) AS cleared
        FROM word_connect_puzzles GROUP BY difficulty`);

    const hardest: Array<Record<string, string>> = await this.dataSource.query(`
      SELECT id, "subjectKey", difficulty, "timesPlayed", "timesCleared", words
        FROM word_connect_puzzles
       WHERE "timesPlayed" >= 5
       ORDER BY ("timesCleared"::float / "timesPlayed") ASC, "timesPlayed" DESC LIMIT 5`);

    const wordsTotal = num(k.words);
    const wrong = num(k.wrong);
    return {
      days: d,
      kpis: {
        totalPlays: num(k.plays),
        uniquePlayers: num(k.players),
        avgScore: Math.round(num(k.avg_score)),
        completionRate: Math.round(num(k.completion) * 100),
        avgSessionSeconds: Math.round(num(k.avg_secs)),
        wordsSolved: wordsTotal,
        wordsMissed: num(k.missed),
        accuracy: wordsTotal + wrong > 0 ? Math.round((wordsTotal / (wordsTotal + wrong)) * 100) : 0,
        levelsCleared: num(k.levels),
        totalCashAwarded: num(k.cash),
        totalXpAwarded: num(k.xp),
      },
      daily: series,
      bySubject: bySubject.map((r) => ({
        subjectKey: r.subjectKey,
        subjectName: wordConnectSubjectMeta(r.subjectKey).name,
        plays: num(r.plays),
        avgScore: Math.round(num(r.avg_score)),
        wordsSolved: num(r.words),
        completionRate: Math.round(num(r.completion) * 100),
      })),
      byDifficulty: byDifficulty.map((r) => ({
        difficulty: r.difficulty,
        puzzles: num(r.puzzles),
        timesPlayed: num(r.played),
        clearRate: num(r.played) ? Math.round((num(r.cleared) / num(r.played)) * 100) : 0,
      })),
      hardestPuzzles: hardest.map((r) => ({
        id: r.id,
        subjectKey: r.subjectKey,
        subjectName: wordConnectSubjectMeta(r.subjectKey).name,
        difficulty: r.difficulty,
        timesPlayed: num(r.timesPlayed),
        clearRate: Math.round((num(r.timesCleared) / Math.max(1, num(r.timesPlayed))) * 100),
        words: (JSON.parse(JSON.stringify(r.words)) as WcPlacedWord[]).map((w) => w.word),
      })),
    };
  }
}
