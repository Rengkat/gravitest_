import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameSetting } from './entities/game-setting.entity';
import {
  DEFAULT_HEIST_SETTINGS,
  HeistSettings,
  mergeHeistSettings,
  validateHeistSettings,
} from './algebra-heist-rules';
import { UpdateHeistSettingsDto } from './dto/algebra-heist.dto';
import { CacheService } from 'src/redis/cache.service';

export const ALGEBRA_HEIST_KEY = 'algebra-heist';

@Injectable()
export class AlgebraHeistSettingsService {
  constructor(
    @InjectRepository(GameSetting) private readonly repo: Repository<GameSetting>,
    private readonly cache: CacheService,
  ) {}

  /** Effective settings: stored values merged over the defaults. */
  async get(): Promise<HeistSettings> {
    const row = await this.repo.findOne({ where: { key: ALGEBRA_HEIST_KEY } });
    return mergeHeistSettings(row?.value);
  }

  async update(dto: UpdateHeistSettingsDto, adminId?: string | null): Promise<HeistSettings> {
    const current = await this.get();
    const patch = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    const next = mergeHeistSettings({
      ...current,
      ...patch,
      scoring: { ...current.scoring, ...(dto.scoring ?? {}) },
    });
    const problems = validateHeistSettings(next);
    if (problems.length) throw new BadRequestException(problems);
    await this.save(next, adminId);
    return next;
  }

  async reset(adminId?: string | null): Promise<HeistSettings> {
    await this.save(DEFAULT_HEIST_SETTINGS, adminId);
    return DEFAULT_HEIST_SETTINGS;
  }

  private async save(value: HeistSettings, adminId?: string | null) {
    await this.repo.save(
      this.repo.create({ key: ALGEBRA_HEIST_KEY, value: value as unknown as Record<string, unknown>, updatedById: adminId ?? null }),
    );
    await this.cache.del('games:heist:config-counts', 'games:overview:admin', 'games:overview:public');
  }
}
