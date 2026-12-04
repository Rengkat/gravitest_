import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KARMEN_SETTINGS_ID, KarmenSettingsEntity } from './entities/karmen-settings.entity';
import {
  DEFAULT_KARMEN_SETTINGS,
  KarmenSettings,
  mergeKarmenSettings,
  validateKarmenSettings,
} from './karmen-rules';
import { UpdateKarmenSettingsDto } from './dto/karmen-admin.dto';

@Injectable()
export class KarmenSettingsService {
  constructor(
    @InjectRepository(KarmenSettingsEntity)
    private readonly repo: Repository<KarmenSettingsEntity>,
  ) {}

  /** Effective settings: stored values merged over the defaults. Read-only. */
  async get(): Promise<KarmenSettings> {
    const row = await this.repo.findOne({ where: { id: KARMEN_SETTINGS_ID } });
    return mergeKarmenSettings(row?.config);
  }

  async update(dto: UpdateKarmenSettingsDto, adminId?: string): Promise<KarmenSettings> {
    const current = await this.get();
    const patch = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as Partial<KarmenSettings>;
    const next = mergeKarmenSettings({
      ...current,
      ...patch,
      points: { ...current.points, ...(dto.points ?? {}) },
      finalChase: { ...current.finalChase, ...(dto.finalChase ?? {}) },
      clueLabels: { ...current.clueLabels, ...(dto.clueLabels ?? {}) },
      clueTemplates: { ...current.clueTemplates, ...(dto.clueTemplates ?? {}) },
      map: {
        viewBox: (dto.map as { viewBox?: string } | undefined)?.viewBox ?? current.map.viewBox,
        zoneNames: { ...current.map.zoneNames, ...((dto.map as { zoneNames?: Record<string, string> } | undefined)?.zoneNames ?? {}) },
      },
    } as Partial<KarmenSettings>);

    const problems = validateKarmenSettings(next);
    if (problems.length) throw new BadRequestException(problems);

    await this.repo.upsert({ id: KARMEN_SETTINGS_ID, config: next, updatedById: adminId ?? null }, ['id']);
    return next;
  }

  async reset(adminId?: string): Promise<KarmenSettings> {
    await this.repo.upsert(
      { id: KARMEN_SETTINGS_ID, config: DEFAULT_KARMEN_SETTINGS, updatedById: adminId ?? null },
      ['id'],
    );
    return DEFAULT_KARMEN_SETTINGS;
  }
}
