import { Controller, Get } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import { GamesService } from './games.service';
import { KarmenService } from './karmen.service';
import { KarmenSettingsService } from './karmen-settings.service';
import { topPrize } from './games-admin.util';
import { WordConnectSession } from './entities/word-connect-session.entity';
import { WordConnectPuzzle } from './entities/word-connect-puzzle.entity';

export type AdminGameStatus = 'active' | 'maintenance';

export interface AdminGameCard {
  slug: string; // matches the student route / the admin panel to open
  name: string;
  category: string;
  description: string;
  status: AdminGameStatus;
  contentLabel: string; // what "content" counts for this game
  stats: {
    plays: number;
    players: number;
    avgScore: number;
    winRate: number;
    content: number;
  };
  /** Plays per day for the last 7 days, oldest first. */
  activity: number[];
  ready: boolean;
  /** Which admin panels this game has real data behind. */
  panels: { settings: boolean; content: boolean; analytics: boolean };
}

// The admin Games dashboard: one card per game, built entirely from the database
// (this used to be hard-coded sample data).
@ApiTags('Admin — Games')
@ApiBearerAuth()
@Controller('admin/games')
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class GamesAdminController {
  constructor(
    private readonly games: GamesService,
    private readonly karmen: KarmenService,
    private readonly karmenSettings: KarmenSettingsService,
    @InjectRepository(WordConnectSession)
    private readonly wcSessions: Repository<WordConnectSession>,
    @InjectRepository(WordConnectPuzzle)
    private readonly wcPuzzles: Repository<WordConnectPuzzle>,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Real stats and status for every game' })
  async overview(): Promise<AdminGameCard[]> {
    const [scholar, karmen, wc, karmenCfg] = await Promise.all([
      this.games.getAdminStats(),
      this.karmen.getAdminStats(),
      this.wordConnectStats(),
      this.karmenSettings.get(),
    ]);
    const [aScholar, aKarmen, aWc] = await Promise.all([
      this.activity(
        `game_sessions`,
        `AND "gameSlug" = 'who-wants-to-be-a-scholar'`,
      ),
      this.activity(`karmen_sessions`),
      this.activity(`word_connect_sessions`),
    ]);
    const s = scholar.settings;
    return [
      {
        slug: 'scholar',
        name: 'Who Wants to Be a Scholar?',
        category: 'Trivia',
        description: `Answer ${s.questionsPerGame} questions correctly to win \u20A6${topPrize(s.prizeLadder).toLocaleString('en-NG')}`,
        status: s.status,
        contentLabel: 'Questions',
        stats: {
          plays: scholar.plays,
          players: scholar.players,
          avgScore: scholar.avgScore,
          winRate: scholar.winRate,
          content: scholar.content,
        },
        activity: aScholar,
        ready: scholar.ready,
        panels: { settings: true, content: true, analytics: true },
      },
      {
        slug: 'karmen',
        name: karmenCfg.title,
        category: 'Adventure',
        description: karmenCfg.subtitle,
        status: karmenCfg.status,
        contentLabel: 'Locations',
        stats: {
          plays: karmen.plays,
          players: karmen.players,
          avgScore: karmen.avgScore,
          winRate: karmen.winRate,
          content: karmen.content,
        },
        activity: aKarmen,
        ready: karmen.ready,
        panels: { settings: true, content: true, analytics: true },
      },
      {
        slug: 'word-connect',
        name: 'Word Connect',
        category: 'Puzzle',
        description: 'Fill the board by spelling words correctly.',
        status: 'active',
        contentLabel: 'Puzzles',
        stats: wc,
        activity: aWc,
        ready: wc.content > 0,
        panels: { settings: false, content: false, analytics: false },
      },
    ].map((g) => g as AdminGameCard);
  }

  private async wordConnectStats() {
    const raw = await this.wcSessions
      .createQueryBuilder('s')
      .select('COUNT(*)', 'plays')
      .addSelect('COUNT(DISTINCT s.userId)', 'players')
      .addSelect('COALESCE(AVG(s.cash), 0)', 'avgScore')
      .addSelect(`COUNT(*) FILTER (WHERE s.status = 'completed')`, 'wins')
      .where(`s.status != 'in_progress'`)
      .getRawOne();
    const content = await this.wcPuzzles.count({ where: { isActive: true } });
    const plays = parseInt(raw?.plays ?? '0', 10);
    return {
      plays,
      players: parseInt(raw?.players ?? '0', 10),
      avgScore: Math.round(parseFloat(raw?.avgScore ?? '0')),
      winRate: plays
        ? Math.round((parseInt(raw?.wins ?? '0', 10) / plays) * 100)
        : 0,
      content,
    };
  }

  /** Finished games per day for the last 7 days (oldest first), zero-filled. */
  private async activity(table: string, extraWhere = ''): Promise<number[]> {
    const rows: { d: string; n: string }[] =
      await this.wcSessions.manager.query(
        `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS d, COUNT(*)::text AS n
       FROM "${table}"
       WHERE "createdAt" >= date_trunc('day', now()) - interval '6 days'
         AND "status" != 'in_progress' ${extraWhere}
       GROUP BY d`,
      );
    const byDay = new Map(rows.map((r) => [r.d, parseInt(r.n, 10)]));
    const out: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      out.push(byDay.get(d.toISOString().slice(0, 10)) ?? 0);
    }
    return out;
  }
}
