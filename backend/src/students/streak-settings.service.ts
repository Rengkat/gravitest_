import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameSetting } from 'src/games/entities/game-setting.entity';
import {
  DEFAULT_STREAK_RULES,
  StreakRules,
  mergeStreakRules,
  validateStreakRules,
} from './streak-rules';
import { UpdateStreakRulesDto } from './dto/engagement.dto';

export const STREAK_RULES_KEY = 'streak-rules';
const MEMO_MS = 15_000;

// Admin-editable streak rules, stored in the generic game_settings table.
@Injectable()
export class StreakSettingsService {
  private memo: { at: number; value: StreakRules } | null = null;

  constructor(
    @InjectRepository(GameSetting)
    private readonly repo: Repository<GameSetting>,
  ) {}

  async get(): Promise<StreakRules> {
    if (this.memo && Date.now() - this.memo.at < MEMO_MS)
      return this.memo.value;
    const row = await this.repo.findOne({ where: { key: STREAK_RULES_KEY } });
    const value = mergeStreakRules(row?.value);
    this.memo = { at: Date.now(), value };
    return value;
  }

  async update(
    dto: UpdateStreakRulesDto,
    adminId?: string | null,
  ): Promise<StreakRules> {
    this.memo = null;
    const current = await this.get();
    const patch = Object.fromEntries(
      Object.entries(dto).filter(([, v]) => v !== undefined),
    );
    const next = mergeStreakRules({ ...current, ...patch });
    const problems = validateStreakRules(next);
    if (problems.length) throw new BadRequestException(problems);
    await this.save(next, adminId);
    return next;
  }

  async reset(adminId?: string | null): Promise<StreakRules> {
    await this.save(DEFAULT_STREAK_RULES, adminId);
    return DEFAULT_STREAK_RULES;
  }

  private async save(value: StreakRules, adminId?: string | null) {
    await this.repo.save(
      this.repo.create({
        key: STREAK_RULES_KEY,
        value: value as unknown as Record<string, unknown>,
        updatedById: adminId ?? null,
      }),
    );
    this.memo = null;
  }
}
