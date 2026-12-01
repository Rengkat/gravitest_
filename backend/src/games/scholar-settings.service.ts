import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SCHOLAR_SETTINGS_ID,
  ScholarSettingsEntity,
} from './entities/scholar-settings.entity';
import {
  ScholarSettings,
  DEFAULT_SCHOLAR_SETTINGS,
  mergeSettings,
  validateSettings,
} from './scholar-rules';
import { UpdateScholarSettingsDto } from './dto/scholar-game.dto';

@Injectable()
export class ScholarSettingsService {
  constructor(
    @InjectRepository(ScholarSettingsEntity)
    private readonly repo: Repository<ScholarSettingsEntity>,
  ) {}

  /** Effective settings: stored values merged over the defaults. Read-only — never writes. */
  async get(): Promise<ScholarSettings> {
    const row = await this.repo.findOne({ where: { id: SCHOLAR_SETTINGS_ID } });
    return mergeSettings(row?.config);
  }

  async update(dto: UpdateScholarSettingsDto, adminId?: string): Promise<ScholarSettings> {
    const current = await this.get();
    const patch: Partial<ScholarSettings> = {};
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined) (patch as any)[k] = v;
    }
    // An empty subject list means "all subjects".
    if (Array.isArray(patch.enabledSubjects) && patch.enabledSubjects.length === 0) {
      patch.enabledSubjects = null;
    }
    const next = mergeSettings({
      ...current,
      ...patch,
      lifelines: { ...current.lifelines, ...(dto.lifelines ?? {}) },
    });

    const problems = validateSettings(next);
    if (problems.length) throw new BadRequestException(problems);

    // Race-safe upsert on the fixed primary key.
    await this.repo.upsert(
      { id: SCHOLAR_SETTINGS_ID, config: next, updatedById: adminId ?? null },
      ['id'],
    );
    return next;
  }

  async reset(adminId?: string): Promise<ScholarSettings> {
    
    await this.repo.upsert(
      { id: SCHOLAR_SETTINGS_ID, config: DEFAULT_SCHOLAR_SETTINGS, updatedById: adminId ?? null },
      ['id'],
    );
    return DEFAULT_SCHOLAR_SETTINGS;
  }
}
