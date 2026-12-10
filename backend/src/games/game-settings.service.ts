import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameSetting } from './entities/game-setting.entity';
import { mergeHeistSettings } from './algebra-heist-rules';

export type GameStatus = 'active' | 'beta' | 'maintenance' | 'disabled';

export interface WordConnectSettings {
  status: GameStatus;
  livesPerLevel: number; // hearts per level
  baseReward: number; // ₦ per correct word
  perfectBonus: number; // extra ₦ when solved on full hearts
  levelsPerGame: number; // puzzles played per game
  tileCount: number; // letter circles shown (answer + decoys)
  minDecoys: number; // always at least this many wrong letters
  leaderboardEnabled: boolean;
}

export const WORD_CONNECT_DEFAULTS: WordConnectSettings = {
  status: 'active',
  livesPerLevel: 3,
  baseReward: 500,
  perfectBonus: 200,
  levelsPerGame: 8,
  tileCount: 14,
  minDecoys: 5,
  leaderboardEnabled: true,
};

export const WORD_CONNECT_KEY = 'word-connect';

const STATUSES: GameStatus[] = ['active', 'beta', 'maintenance', 'disabled'];

const clamp = (n: unknown, min: number, max: number, fallback: number): number => {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback;
  return Math.min(max, Math.max(min, v));
};

/** Coerces anything stored/submitted into a safe, in-range settings object. */
export function sanitizeWordConnectSettings(
  raw: Partial<Record<keyof WordConnectSettings, unknown>>,
  base: WordConnectSettings = WORD_CONNECT_DEFAULTS,
): WordConnectSettings {
  const d = base;
  return {
    status: STATUSES.includes(raw.status as GameStatus) ? (raw.status as GameStatus) : d.status,
    livesPerLevel: clamp(raw.livesPerLevel ?? d.livesPerLevel, 1, 5, d.livesPerLevel),
    baseReward: clamp(raw.baseReward ?? d.baseReward, 0, 100000, d.baseReward),
    perfectBonus: clamp(raw.perfectBonus ?? d.perfectBonus, 0, 100000, d.perfectBonus),
    levelsPerGame: clamp(raw.levelsPerGame ?? d.levelsPerGame, 1, 30, d.levelsPerGame),
    tileCount: clamp(raw.tileCount ?? d.tileCount, 10, 20, d.tileCount),
    minDecoys: clamp(raw.minDecoys ?? d.minDecoys, 2, 10, d.minDecoys),
    leaderboardEnabled:
      typeof raw.leaderboardEnabled === 'boolean' ? raw.leaderboardEnabled : d.leaderboardEnabled,
  };
}

@Injectable()
export class GameSettingsService {
  constructor(@InjectRepository(GameSetting) private readonly repo: Repository<GameSetting>) {}

  async getWordConnect(): Promise<WordConnectSettings> {
    const row = await this.repo.findOne({ where: { key: WORD_CONNECT_KEY } });
    return sanitizeWordConnectSettings((row?.value ?? {}) as Record<string, unknown>);
  }

  async updateWordConnect(
    patch: Partial<WordConnectSettings>,
    adminId: string | null,
  ): Promise<WordConnectSettings> {
    const current = await this.getWordConnect();
    const next = sanitizeWordConnectSettings(patch as Record<string, unknown>, current);
    await this.repo.save(
      this.repo.create({ key: WORD_CONNECT_KEY, value: next as unknown as Record<string, unknown>, updatedById: adminId }),
    );
    return next;
  }

  /** Status of any game; Word Connect and Algebra Heist store theirs, others are active. */
  async statusFor(slug: string): Promise<GameStatus> {
    if (slug === WORD_CONNECT_KEY) return (await this.getWordConnect()).status;
    if (slug === 'algebra-heist') {
      const row = await this.repo.findOne({ where: { key: 'algebra-heist' } });
      return mergeHeistSettings(row?.value).status;
    }
    return 'active';
  }
}
