import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  WordConnectDifficulty,
  WordConnectPuzzle,
  WordConnectWord,
} from './entities/word-connect-puzzle.entity';
import {
  WordConnectSession,
  WordConnectSessionStatus,
} from './entities/word-connect-session.entity';
import { GameSettingsService, WordConnectSettings } from './game-settings.service';
import { isAppSubject, wordConnectSubjectMeta } from './word-connect-subjects';
import { StudentsService } from 'src/students/students.service';
import { SubscriptionsService } from 'src/subscriptions/subscriptions.service';
import { SubscriptionTier } from 'src/common/enums/enums';

const INCENTIVE_ELIGIBLE_TIERS = new Set([
  SubscriptionTier.BASIC,
  SubscriptionTier.STANDARD,
  SubscriptionTier.PREMIUM,
  SubscriptionTier.ENTERPRISE,
]);

const DIFFICULTY_RANK: Record<WordConnectDifficulty, number> = { easy: 0, medium: 1, hard: 2 };
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// What the client may know about a word before it is solved: where it sits,
// how long it is and its clue — never the letters.
export interface SafeWord {
  index: number;
  dir: 'h' | 'v';
  row: number;
  col: number;
  length: number;
  clue: string;
  solved: boolean;
  letters?: string; // only once solved / revealed
}

export interface SafeLevel {
  levelNumber: number;
  totalLevels: number;
  subjectKey: string;
  subjectName: string;
  difficulty: WordConnectDifficulty;
  words: SafeWord[];
  tiles: string[]; // shuffled letters for the active word, with decoys
  activeWordIndex: number;
  lives: number;
  maxLives: number;
  cash: number;
}

export interface SessionRules {
  livesPerLevel: number;
  baseReward: number;
  perfectBonus: number;
}

interface LeaderRow {
  userId: string;
  bestScore: string;
  wordsSolved: string;
  gamesPlayed: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

/** How many levels of each difficulty a game of `n` levels contains. */
export function difficultyQuota(n: number): Record<WordConnectDifficulty, number> {
  const easy = Math.round(n * 0.35);
  const hard = Math.round(n * 0.3);
  return { easy, hard, medium: Math.max(0, n - easy - hard) };
}

@Injectable()
export class WordConnectService {
  private readonly logger = new Logger(WordConnectService.name);

  constructor(
    @InjectRepository(WordConnectPuzzle)
    private readonly puzzleRepo: Repository<WordConnectPuzzle>,
    @InjectRepository(WordConnectSession)
    private readonly sessionRepo: Repository<WordConnectSession>,
    private readonly settingsService: GameSettingsService,
    private readonly studentsService: StudentsService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  // ── CONFIG (public rules shown in the UI — never hard-coded there) ──────
  async getConfig() {
    const s = await this.settingsService.getWordConnect();
    return {
      status: s.status,
      livesPerLevel: s.livesPerLevel,
      baseReward: s.baseReward,
      perfectBonus: s.perfectBonus,
      levelsPerGame: s.levelsPerGame,
      leaderboardEnabled: s.leaderboardEnabled,
    };
  }

  // ── SUBJECTS (with this player's progress) ──────────────────────────────
  async getSubjects(userId: string) {
    const settings = await this.settingsService.getWordConnect();
    const puzzles = await this.puzzleRepo.find({
      where: { isActive: true },
      select: ['id', 'subjectKey', 'subjectName', 'icon', 'color'],
    });
    const seen = await this.getSeenIdsBySubject(userId);
    const best = await this.sessionRepo
      .createQueryBuilder('s')
      .select('s.subjectKey', 'subjectKey')
      .addSelect('MAX(s.cash)', 'best')
      .where('s.userId = :userId', { userId })
      .andWhere('s.status != :ip', { ip: WordConnectSessionStatus.IN_PROGRESS })
      .groupBy('s.subjectKey')
      .getRawMany<{ subjectKey: string; best: string }>();
    const bestBySubject = new Map(best.map((b) => [b.subjectKey, parseInt(b.best, 10) || 0]));

    const bySubject = new Map<string, WordConnectPuzzle[]>();
    puzzles.forEach((p) => bySubject.set(p.subjectKey, [...(bySubject.get(p.subjectKey) ?? []), p]));

    return Array.from(bySubject.entries())
      .map(([subjectKey, list]) => {
        const info = wordConnectSubjectMeta(subjectKey);
        const ids = new Set(list.map((p) => p.id));
        let discovered = 0;
        (seen.get(subjectKey) ?? new Set<string>()).forEach((id) => ids.has(id) && discovered++);
        return {
          subjectKey,
          subjectName: list[0].subjectName || info.name,
          icon: list[0].icon || info.icon,
          color: list[0].color || info.color,
          puzzleCount: list.length,
          levelsPerGame: Math.min(settings.levelsPerGame, list.length),
          puzzlesDiscovered: discovered,
          bestScore: bestBySubject.get(subjectKey) ?? 0,
        };
      })
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
  }

  // ── START ───────────────────────────────────────────────────────────────
  async startSession(userId: string, subjectKey: string) {
    if (!isAppSubject(subjectKey)) throw new BadRequestException('Unknown subject.');
    const settings = await this.settingsService.getWordConnect();
    if (settings.status === 'maintenance' || settings.status === 'disabled') {
      throw new ForbiddenException(
        settings.status === 'maintenance'
          ? 'Word Connect is down for maintenance. Please try again soon.'
          : 'Word Connect is not available right now.',
      );
    }

    // Close out anything left running (closed tab, lost connection) — keeps
    // the score the player had earned and awards its XP, instead of dropping it.
    const stale = await this.sessionRepo.find({
      where: { userId, status: WordConnectSessionStatus.IN_PROGRESS },
    });
    for (const s of stale) await this.finishSession(s, WordConnectSessionStatus.QUIT);

    const sequence = await this.pickSequence(userId, subjectKey, settings.levelsPerGame);
    if (!sequence.length) {
      throw new BadRequestException('No puzzles available for that subject yet.');
    }

    const saved = await this.sessionRepo.save(
      this.sessionRepo.create({
        userId,
        subjectKey,
        status: WordConnectSessionStatus.IN_PROGRESS,
        puzzleSequence: sequence.map((p) => p.id),
        currentIndex: 0,
        solvedWords: [],
        lives: settings.livesPerLevel,
        cash: 0,
        totalWordsSolved: 0,
        xpEarned: 0,
        levelsCleared: 0,
        wrongAttempts: 0,
        wordsMissed: 0,
        rules: {
          livesPerLevel: settings.livesPerLevel,
          baseReward: settings.baseReward,
          perfectBonus: settings.perfectBonus,
        },
      }),
    );
    const level = await this.buildLevel(this.sessionRepo.manager, saved, settings);
    return { sessionId: saved.id, level };
  }

  // ── SUBMIT ONE WORD ─────────────────────────────────────────────────────
  async submitWord(userId: string, sessionId: string, wordIndex: number, guess: string) {
    const settings = await this.settingsService.getWordConnect();

    const result = await this.sessionRepo.manager.transaction(async (em) => {
      // Row lock: two rapid taps / tabs can't both spend the same heart.
      const session = await em.findOne(WordConnectSession, {
        where: { id: sessionId },
        lock: { mode: 'pessimistic_write' },
      });
      this.assertOwnedInProgress(session, userId);
      const s = session;
      const rules = this.rulesOf(s, settings);

      const puzzle = await this.currentPuzzle(em, s);
      const target = puzzle.words[wordIndex];
      if (!target) throw new BadRequestException('No such word in this puzzle.');
      if (s.solvedWords.includes(target.word)) {
        throw new BadRequestException('That word is already solved.');
      }

      const isCorrect = guess.trim().toUpperCase() === target.word;
      let earned = 0;
      let levelComplete = false;
      let levelCleared = false;
      let revealed: { index: number; letters: string } | undefined;

      if (isCorrect) {
        earned = rules.baseReward + (s.lives === rules.livesPerLevel ? rules.perfectBonus : 0);
        s.cash += earned;
        s.solvedWords = [...s.solvedWords, target.word];
        s.totalWordsSolved += 1;
        levelComplete = s.solvedWords.length >= puzzle.words.length;
        levelCleared = levelComplete;
      } else {
        s.lives -= 1;
        s.wrongAttempts += 1;
        if (s.lives <= 0) {
          // Out of hearts: that word is revealed and the level ends.
          revealed = { index: wordIndex, letters: target.word };
          s.wordsMissed += 1;
          levelComplete = true;
        }
      }

      const livesAfter = Math.max(0, s.lives);

      if (levelComplete) {
        await em.increment(WordConnectPuzzle, { id: puzzle.id }, 'timesPlayed', 1);
        if (levelCleared) {
          s.levelsCleared += 1;
          await em.increment(WordConnectPuzzle, { id: puzzle.id }, 'timesCleared', 1);
        }
      }

      let sessionFinished = false;
      if (levelComplete) {
        sessionFinished = s.currentIndex + 1 >= s.puzzleSequence.length;
        s.currentIndex += 1;
        if (!sessionFinished) {
          s.lives = rules.livesPerLevel;
          s.solvedWords = [];
        }
      }
      await em.save(s);
      const level = sessionFinished ? null : await this.buildLevel(em, s, settings);

      return {
        s,
        body: {
          isCorrect,
          earned,
          cash: s.cash,
          lives: livesAfter,
          levelComplete,
          levelCleared,
          sessionFinished,
          revealed,
          level,
        },
      };
    });

    let xpEarned: number | undefined;
    let totals: { totalWordsSolved: number; levelsCleared: number } | undefined;
    if (result.body.sessionFinished) {
      const fin = await this.finishSession(result.s, WordConnectSessionStatus.COMPLETED);
      xpEarned = fin.xpEarned;
      totals = { totalWordsSolved: fin.totalWordsSolved, levelsCleared: fin.levelsCleared };
    }
    return { ...result.body, xpEarned, totals };
  }

  // ── QUIT ────────────────────────────────────────────────────────────────
  async quitSession(userId: string, sessionId: string) {
    const session = await this.sessionRepo.findOne({ where: { id: sessionId } });
    this.assertOwnedInProgress(session, userId);
    const fin = await this.finishSession(session, WordConnectSessionStatus.QUIT);
    return { cash: fin.cash, xpEarned: fin.xpEarned };
  }

  // ── MY STATS (dashboard + landing) ──────────────────────────────────────
  async getMyStats(userId: string) {
    const [agg] = await this.sessionRepo.query(
      `SELECT COALESCE(MAX(cash),0) AS "best", COUNT(*) AS "played",
              COALESCE(SUM("totalWordsSolved"),0) AS "words",
              COALESCE(SUM("levelsCleared"),0) AS "levels",
              COALESCE(SUM(cash),0) AS "earned",
              COALESCE(SUM("xpEarned"),0) AS "xp",
              MAX("endedAt") AS "last"
         FROM word_connect_sessions
        WHERE "userId" = $1 AND status != 'in_progress'`,
      [userId],
    );
    const perSubject: { subjectKey: string; played: string; best: string }[] =
      await this.sessionRepo.query(
        `SELECT "subjectKey", COUNT(*) AS "played", MAX(cash) AS "best"
           FROM word_connect_sessions
          WHERE "userId" = $1 AND status != 'in_progress'
          GROUP BY "subjectKey" ORDER BY MAX(cash) DESC, COUNT(*) DESC`,
        [userId],
      );
    const top = perSubject[0];
    const topMeta = top ? wordConnectSubjectMeta(top.subjectKey) : null;
    return {
      highScore: parseInt(agg.best, 10) || 0,
      gamesPlayed: parseInt(agg.played, 10) || 0,
      wordsSolved: parseInt(agg.words, 10) || 0,
      levelsCleared: parseInt(agg.levels, 10) || 0,
      totalEarned: parseInt(agg.earned, 10) || 0,
      totalXp: parseInt(agg.xp, 10) || 0,
      lastPlayedAt: agg.last ? new Date(agg.last).toISOString() : null,
      bestSubject:
        top && topMeta
          ? {
              subjectKey: top.subjectKey,
              subjectName: topMeta.name,
              icon: topMeta.icon,
              bestScore: parseInt(top.best, 10) || 0,
            }
          : null,
    };
  }

  // ── LEADERBOARD ─────────────────────────────────────────────────────────
  async getMonthlyLeaderboard(params: { page: number; limit: number; currentUserId?: string }) {
    const { page, limit, currentUserId } = params;
    const now = new Date();
    if (!(await this.settingsService.getWordConnect()).leaderboardEnabled) {
      return {
        entries: [],
        currentUserEntry: null,
        total: 0,
        page,
        limit,
        totalPages: 1,
        periodResetsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
      };
    }
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const periodResetsAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const base = `FROM word_connect_sessions s
        INNER JOIN users u ON u.id = s."userId"
        WHERE s."createdAt" >= $1 AND s.status != 'in_progress' AND s.cash > 0`;

    const [{ count }] = await this.sessionRepo.query(
      `SELECT COUNT(DISTINCT s."userId") AS "count" ${base}`,
      [monthStart],
    );
    const total = parseInt(count, 10) || 0;

    const rowsSql = (extraWhere: string) => `
      SELECT s."userId" AS "userId", MAX(s.cash) AS "bestScore",
             SUM(s."totalWordsSolved") AS "wordsSolved", COUNT(*) AS "gamesPlayed",
             u."firstName" AS "firstName", u."lastName" AS "lastName", u."avatarUrl" AS "avatarUrl"
        ${base} ${extraWhere}
       GROUP BY s."userId", u."firstName", u."lastName", u."avatarUrl"`;

    const rows: LeaderRow[] = await this.sessionRepo.query(
      `${rowsSql('')} ORDER BY "bestScore" DESC, MIN(s."endedAt") ASC LIMIT $2 OFFSET $3`,
      [monthStart, limit, (page - 1) * limit],
    );

    let mine: LeaderRow | null = null;
    let myRank: number | null = null;
    if (currentUserId) {
      const found: LeaderRow[] = await this.sessionRepo.query(rowsSql(`AND s."userId" = $2`), [
        monthStart,
        currentUserId,
      ]);
      mine = found[0] ?? null;
      if (mine) {
        const [{ ahead }] = await this.sessionRepo.query(
          `SELECT COUNT(*) AS "ahead" FROM (
             SELECT "userId" FROM word_connect_sessions
              WHERE "createdAt" >= $1 AND status != 'in_progress' AND cash > 0
              GROUP BY "userId" HAVING MAX(cash) > $2) t`,
          [monthStart, parseInt(mine.bestScore, 10)],
        );
        myRank = (parseInt(ahead, 10) || 0) + 1;
      }
    }

    const ids = Array.from(new Set([...rows.map((r) => r.userId), ...(mine ? [mine.userId] : [])]));
    const eligibility = new Map<string, boolean>();
    await Promise.all(
      ids.map(async (id) => {
        const sub = await this.subscriptionsService.getCurrentSubscription(id);
        eligibility.set(id, !!sub && sub.isActive() && INCENTIVE_ELIGIBLE_TIERS.has(sub.tier));
      }),
    );
    const toEntry = (r: LeaderRow, rank: number) => ({
      rank,
      userId: r.userId,
      name: `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim(),
      avatarUrl: r.avatarUrl ?? null,
      bestScore: parseInt(r.bestScore, 10) || 0,
      wordsSolved: parseInt(r.wordsSolved, 10) || 0,
      gamesPlayed: parseInt(r.gamesPlayed, 10) || 0,
      incentiveEligible: eligibility.get(r.userId) ?? false,
      isCurrentUser: r.userId === currentUserId,
    });

    return {
      entries: rows.map((r, i) => toEntry(r, (page - 1) * limit + i + 1)),
      currentUserEntry: mine && myRank ? toEntry(mine, myRank) : null,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      periodResetsAt,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PRIVATE
  // ═══════════════════════════════════════════════════════════════════════

  private rulesOf(session: WordConnectSession, settings: WordConnectSettings): SessionRules {
    return (
      session.rules ?? {
        livesPerLevel: settings.livesPerLevel,
        baseReward: settings.baseReward,
        perfectBonus: settings.perfectBonus,
      }
    );
  }

  private assertOwnedInProgress(
    session: WordConnectSession | null,
    userId: string,
  ): asserts session is WordConnectSession {
    if (!session) throw new NotFoundException('Game session not found.');
    if (session.userId !== userId) throw new ForbiddenException('This is not your game session.');
    if (session.status !== WordConnectSessionStatus.IN_PROGRESS) {
      throw new BadRequestException('This game session has already ended.');
    }
  }

  private async currentPuzzle(em: EntityManager, s: WordConnectSession): Promise<WordConnectPuzzle> {
    const id = s.puzzleSequence[s.currentIndex];
    // Deliberately NOT filtered by isActive: a puzzle an admin retires mid-game
    // must still finish for the players already on it.
    const puzzle = await em.findOne(WordConnectPuzzle, { where: { id } });
    if (!puzzle) throw new NotFoundException('Puzzle not found.');
    return puzzle;
  }

  /** Every puzzle id this player has already played, grouped by subject. */
  private async getSeenIdsBySubject(userId: string): Promise<Map<string, Set<string>>> {
    const rows = await this.sessionRepo.find({
      where: { userId },
      select: [
        'id',
        'subjectKey',
        'puzzleSequence',
        'currentIndex',
        'status',
        'totalWordsSolved',
        'wrongAttempts',
      ],
      order: { createdAt: 'DESC' },
      take: 300,
    });
    const out = new Map<string, Set<string>>();
    for (const r of rows) {
      if (r.totalWordsSolved + r.wrongAttempts === 0) continue;
      const played =
        r.status === WordConnectSessionStatus.COMPLETED
          ? r.puzzleSequence
          : r.puzzleSequence.slice(0, r.currentIndex + 1);
      const set = out.get(r.subjectKey) ?? new Set<string>();
      played.forEach((id) => set.add(id));
      out.set(r.subjectKey, set);
    }
    return out;
  }

  /**
   * Chooses the levels for a new game: a mix of easy → hard, always preferring
   * puzzles this player has NOT seen yet, falling back to the longest-ago ones
   * once a subject is exhausted.
   */
  private async pickSequence(
    userId: string,
    subjectKey: string,
    levels: number,
  ): Promise<WordConnectPuzzle[]> {
    const all = await this.puzzleRepo.find({ where: { subjectKey, isActive: true } });
    if (!all.length) return [];
    const seen = (await this.getSeenIdsBySubject(userId)).get(subjectKey) ?? new Set<string>();
    const n = Math.min(levels, all.length);
    const quota = difficultyQuota(n);

    const chosen: WordConnectPuzzle[] = [];
    const taken = new Set<string>();
    const order = (list: WordConnectPuzzle[]) => [
      ...shuffle(list.filter((p) => !seen.has(p.id))),
      ...shuffle(list.filter((p) => seen.has(p.id))),
    ];
    (['easy', 'medium', 'hard'] as WordConnectDifficulty[]).forEach((d) => {
      order(all.filter((p) => p.difficulty === d))
        .slice(0, quota[d])
        .forEach((p) => {
          chosen.push(p);
          taken.add(p.id);
        });
    });
    // A tier with too few puzzles: top up from whatever is left.
    if (chosen.length < n) {
      order(all.filter((p) => !taken.has(p.id)))
        .slice(0, n - chosen.length)
        .forEach((p) => chosen.push(p));
    }
    return chosen.sort((a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty]);
  }

  private async buildLevel(
    em: EntityManager,
    session: WordConnectSession,
    settings: WordConnectSettings,
  ): Promise<SafeLevel> {
    const puzzle = await this.currentPuzzle(em, session);
    const activeIndex = puzzle.words.findIndex((w) => !session.solvedWords.includes(w.word));
    const active = activeIndex >= 0 ? puzzle.words[activeIndex] : null;
    const rules = this.rulesOf(session, settings);
    const info = wordConnectSubjectMeta(puzzle.subjectKey);

    return {
      levelNumber: session.currentIndex + 1,
      totalLevels: session.puzzleSequence.length,
      subjectKey: puzzle.subjectKey,
      subjectName: puzzle.subjectName || info.name,
      difficulty: puzzle.difficulty,
      words: puzzle.words.map((w, i) => {
        const solved = session.solvedWords.includes(w.word);
        const safe: SafeWord = {
          index: i,
          dir: w.dir,
          row: w.row,
          col: w.col,
          length: w.word.length,
          clue: w.clue,
          solved,
        };
        if (solved) safe.letters = w.word;
        return safe;
      }),
      tiles: active ? this.buildTiles(active, settings) : [],
      activeWordIndex: activeIndex,
      lives: session.lives,
      maxLives: rules.livesPerLevel,
      cash: session.cash,
    };
  }

  // The real letters plus random decoys (never letters from the answer),
  // padded to the configured tile count and shuffled.
  private buildTiles(word: WordConnectWord, settings: WordConnectSettings): string[] {
    const letters = word.word.toUpperCase().split('');
    const decoyPool = shuffle(ALPHABET.filter((l) => !letters.includes(l)));
    const decoyCount = Math.min(
      decoyPool.length,
      Math.max(settings.minDecoys, settings.tileCount - letters.length),
    );
    return shuffle([...letters, ...decoyPool.slice(0, decoyCount)]);
  }

  // XP follows the same scaling as before (~1 XP per ₦100) but only when
  // something was actually earned. A game with no attempts at all is deleted
  // rather than stored, so stats and averages aren't polluted by empty runs.
  private async finishSession(
    session: WordConnectSession,
    status: WordConnectSessionStatus,
  ): Promise<WordConnectSession> {
    if (session.totalWordsSolved + session.wrongAttempts === 0) {
      await this.sessionRepo.delete(session.id);
      session.xpEarned = 0;
      return session;
    }
    session.status = status;
    session.endedAt = new Date();
    session.xpEarned = session.totalWordsSolved > 0 ? Math.max(5, Math.round(session.cash / 100)) : 0;
    await this.sessionRepo.save(session);

    if (session.xpEarned > 0) {
      try {
        const profile = await this.studentsService.findByUserId(session.userId);
        await this.studentsService.awardXp({
          studentProfileId: profile.id,
          xp: session.xpEarned,
          reason: 'game_word_connect',
        });
      } catch (err) {
        // No student profile (e.g. an admin testing) — never block the result.
        this.logger.debug(`XP not awarded for session ${session.id}: ${(err as Error).message}`);
      }
    }
    return session;
  }
}
