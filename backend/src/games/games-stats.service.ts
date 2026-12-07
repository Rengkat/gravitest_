import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { GameSettingsService, GameStatus } from './game-settings.service';

// Ids match the frontend game catalogue (lib/constants/games.ts).
export type GameId =
  | 'who-wants-to-be-scholar'
  | 'where-is-madam-karmen'
  | 'word-connect'
  | 'nigerian-trail'
  | 'zombie-logic'
  | 'algebra-heist';

interface TrackedSource {
  id: GameId;
  name: string;
  table: string; // constants only — never user input
  scoreCol: string;
  winStatus: string;
  // Extra WHERE fragment (constants only) — e.g. only this game's rows in a shared table.
  where?: string;
  // Word Connect deletes empty runs; the others store every started game.
  contentSql?: string;
}

const SOURCES: TrackedSource[] = [
  {
    id: 'who-wants-to-be-scholar',
    name: 'Who Wants to Be a Scholar?',
    table: 'game_sessions',
    scoreCol: '"prizeWon"',
    winStatus: 'won',
    where: `"gameSlug" = 'who-wants-to-be-a-scholar'`,
  },
  {
    id: 'where-is-madam-karmen',
    name: 'Where Is Madam Karmen?',
    table: 'karmen_sessions',
    scoreCol: 'score',
    winStatus: 'won',
    contentSql: 'SELECT COUNT(*) AS n FROM karmen_cases',
  },
  {
    id: 'word-connect',
    name: 'Word Connect',
    table: 'word_connect_sessions',
    scoreCol: 'cash',
    winStatus: 'completed',
    contentSql: 'SELECT COUNT(*) AS n FROM word_connect_puzzles WHERE "isActive" = true',
  },
];

// Games that run entirely in the browser and record nothing on the server.
const UNTRACKED: Array<{ id: GameId; name: string }> = [
  { id: 'nigerian-trail', name: 'The Nigerian Trail' },
  { id: 'zombie-logic', name: 'Zombie Logic: Masquerade Exodus' },
  { id: 'algebra-heist', name: "Biodun's Algebra Heist" },
];

export interface GameOverviewRow {
  id: GameId;
  name: string;
  tracked: boolean;
  status: GameStatus;
  totalPlays: number;
  uniquePlayers: number;
  avgScore: number;
  completionRate: number; // 0–100
  avgSessionSeconds: number;
  contentCount: number | null;
  lastPlayedAt: string | null;
  weeklyPlays: number[]; // last 7 days, oldest → newest
}

const num = (v: unknown): number => {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : 0;
  return Number.isFinite(n) ? n : 0;
};

@Injectable()
export class GamesStatsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly settings: GameSettingsService,
  ) {}

  // Plays = finished games (a game still running isn't a result yet).
  private async aggregate(src: TrackedSource) {
    const w = `status != 'in_progress'${src.where ? ` AND ${src.where}` : ''}`;
    const [row] = await this.dataSource.query(
      `SELECT COUNT(*) AS plays,
              COUNT(DISTINCT "userId") AS players,
              COALESCE(AVG(${src.scoreCol}),0) AS avg_score,
              COALESCE(AVG(CASE WHEN status = '${src.winStatus}' THEN 1.0 ELSE 0 END),0) AS win_rate,
              COALESCE(AVG(LEAST(EXTRACT(EPOCH FROM ("endedAt" - "createdAt")), 1800)),0) AS avg_secs,
              MAX("endedAt") AS last_at
         FROM ${src.table} WHERE ${w}`,
    );
    const daily: { d: string; n: string }[] = await this.dataSource.query(
      `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS d, COUNT(*) AS n
         FROM ${src.table}
        WHERE ${w} AND "createdAt" >= (CURRENT_DATE - INTERVAL '6 days')
        GROUP BY 1`,
    );
    const byDay = new Map(daily.map((r) => [r.d, num(r.n)]));
    const weekly: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      weekly.push(byDay.get(d.toISOString().slice(0, 10)) ?? 0);
    }
    let content: number | null = null;
    if (src.contentSql) {
      const [c] = await this.dataSource.query(src.contentSql);
      content = num(c?.n);
    }
    return {
      totalPlays: num(row.plays),
      uniquePlayers: num(row.players),
      avgScore: Math.round(num(row.avg_score)),
      completionRate: Math.round(num(row.win_rate) * 100),
      avgSessionSeconds: Math.round(num(row.avg_secs)),
      contentCount: content,
      lastPlayedAt: row.last_at ? new Date(row.last_at).toISOString() : null,
      weeklyPlays: weekly,
    };
  }

  /** Admin → Games page. Every number comes from the database. */
  async getAdminOverview(): Promise<GameOverviewRow[]> {
    const tracked = await Promise.all(
      SOURCES.map(async (src): Promise<GameOverviewRow> => {
        const [agg, status] = await Promise.all([
          this.aggregate(src),
          this.settings.statusFor(src.id),
        ]);
        return { id: src.id, name: src.name, tracked: true, status, ...agg };
      }),
    );
    const untracked: GameOverviewRow[] = UNTRACKED.map((g) => ({
      id: g.id,
      name: g.name,
      tracked: false,
      status: 'active',
      totalPlays: 0,
      uniquePlayers: 0,
      avgScore: 0,
      completionRate: 0,
      avgSessionSeconds: 0,
      contentCount: null,
      lastPlayedAt: null,
      weeklyPlays: [0, 0, 0, 0, 0, 0, 0],
    }));
    return [...tracked, ...untracked];
  }

  /** Student hub: just the crowd numbers per game. */
  async getPublicSummary() {
    const rows = await this.getAdminOverview();
    return rows
      .filter((r) => r.tracked)
      .map((r) => ({
        id: r.id,
        players: r.uniquePlayers,
        plays: r.totalPlays,
        completionRate: r.completionRate,
      }));
  }

  /** Student dashboard: this player's results across games, one call. */
  async getStudentOverview(userId: string) {
    const out = await Promise.all(
      SOURCES.map(async (src) => {
        const w = `"userId" = $1 AND status != 'in_progress'${src.where ? ` AND ${src.where}` : ''}`;
        const [r] = await this.dataSource.query(
          `SELECT COUNT(*) AS played, COALESCE(MAX(${src.scoreCol}),0) AS best,
                  COALESCE(SUM("xpEarned"),0) AS xp, MAX("endedAt") AS last
             FROM ${src.table} WHERE ${w}`,
          [userId],
        );
        return {
          id: src.id,
          name: src.name,
          gamesPlayed: num(r.played),
          bestScore: num(r.best),
          totalXp: num(r.xp),
          lastPlayedAt: r.last ? new Date(r.last).toISOString() : null,
        };
      }),
    );
    return out;
  }
}
