import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KarmenCase } from '../entities/karmen-case.entity';
import { KarmenInterrogationQuestion } from '../entities/karmen-interrogation.entity';
import { KarmenRegion } from '../entities/karmen-region.entity';
import { KarmenArtifact } from '../entities/karmen-artifact.entity';
import { KarmenWitness } from '../entities/karmen-witness.entity';
import { KARMEN_CASE_SEED, KARMEN_INTERROGATION_SEED } from './karmen-seed-data';
import {
  KARMEN_ARTIFACT_SEED,
  KARMEN_DECOY_SEED,
  KARMEN_INTERROGATION_SEED_V2,
  KARMEN_REGION_SEED,
  KARMEN_WITNESS_SEED,
} from './karmen-map-seed-data';

// Runs on every boot, same idempotent pattern as AiSeedService — only
// inserts rows that don't already exist (matched by name/question text),
// so re-running it after an admin has edited or added cases never
// clobbers their changes.
@Injectable()
export class KarmenSeedService implements OnModuleInit {
  private readonly logger = new Logger(KarmenSeedService.name);

  constructor(
    @InjectRepository(KarmenCase)
    private readonly caseRepo: Repository<KarmenCase>,
    @InjectRepository(KarmenInterrogationQuestion)
    private readonly interrogationRepo: Repository<KarmenInterrogationQuestion>,
    @InjectRepository(KarmenRegion)
    private readonly regionRepo: Repository<KarmenRegion>,
    @InjectRepository(KarmenArtifact)
    private readonly artifactRepo: Repository<KarmenArtifact>,
    @InjectRepository(KarmenWitness)
    private readonly witnessRepo: Repository<KarmenWitness>,
  ) {}

  async onModuleInit() {
    await this.seedRegions();
    await this.seedCases();
    await this.linkCasesToRegions();
    await this.seedInterrogations();
    await this.seedInterrogationsV2();
    await this.seedArtifacts();
    await this.seedWitnesses();
  }

  // ── The map ────────────────────────────────────────────
  private async seedRegions() {
    const existing = await this.regionRepo.find({ select: ['key'] });
    const have = new Set(existing.map((r) => r.key));
    const toInsert = KARMEN_REGION_SEED.filter((r) => !have.has(r.key));
    if (toInsert.length === 0) return;
    await this.regionRepo.save(toInsert.map((r) => this.regionRepo.create(r)));
    this.logger.log(`Seeded ${toInsert.length} map region(s).`);
  }

  // Cases that pre-date the map get linked to their region by NAME, and get the
  // prototype's decoy answers — but only where those fields are still empty,
  // so anything an admin has set is left alone.
  private async linkCasesToRegions() {
    const regions = await this.regionRepo.find();
    const byName = new Map(regions.map((r) => [r.name.toLowerCase(), r]));
    const cases = await this.caseRepo.find();
    const taken = new Set(cases.map((c) => c.regionKey).filter(Boolean));
    let changed = 0;
    for (const c of cases) {
      let dirty = false;
      if (!c.regionKey) {
        const region = byName.get(c.name.trim().toLowerCase());
        if (region && !taken.has(region.key)) {
          c.regionKey = region.key;
          taken.add(region.key);
          dirty = true;
        }
      }
      if ((!c.wrongAnswers || c.wrongAnswers.length === 0) && KARMEN_DECOY_SEED[c.name]?.length) {
        c.wrongAnswers = KARMEN_DECOY_SEED[c.name];
        dirty = true;
      }
      if (dirty) {
        await this.caseRepo.save(c);
        changed++;
      }
    }
    if (changed) this.logger.log(`Linked ${changed} case(s) to the map / decoys.`);
  }

  private async seedArtifacts() {
    if ((await this.artifactRepo.count()) > 0) return;
    await this.artifactRepo.save(
      KARMEN_ARTIFACT_SEED.map((a, i) => this.artifactRepo.create({ ...a, sortOrder: i, isActive: true })),
    );
    this.logger.log(`Seeded ${KARMEN_ARTIFACT_SEED.length} artifact(s).`);
  }

  private async seedWitnesses() {
    if ((await this.witnessRepo.count()) > 0) return;
    await this.witnessRepo.save(
      KARMEN_WITNESS_SEED.map((w, i) => this.witnessRepo.create({ ...w, sortOrder: i, isActive: true })),
    );
    this.logger.log(`Seeded ${KARMEN_WITNESS_SEED.length} witness(es).`);
  }

  // The prototype's interrogation questions with their witness avatars: insert any
  // that are missing, and give existing ones their avatar if they have none.
  private async seedInterrogationsV2() {
    const existing = await this.interrogationRepo.find();
    const byQuestion = new Map(existing.map((q) => [q.question, q]));
    let added = 0;
    let filled = 0;
    for (const seed of KARMEN_INTERROGATION_SEED_V2) {
      const row = byQuestion.get(seed.question);
      if (!row) {
        await this.interrogationRepo.save(this.interrogationRepo.create({ ...seed, isActive: true }));
        added++;
      } else if (!row.witnessSvg) {
        row.witnessSvg = seed.witnessSvg;
        await this.interrogationRepo.save(row);
        filled++;
      }
    }
    if (added || filled) this.logger.log(`Interrogations: ${added} added, ${filled} avatar(s) filled.`);
  }

  private async seedCases() {
    const existing = await this.caseRepo.find({ select: ['name'] });
    const existingNames = new Set(existing.map((c) => c.name));
    const toInsert = KARMEN_CASE_SEED.filter((s) => !existingNames.has(s.name));
    if (toInsert.length === 0) return;

    await this.caseRepo.save(toInsert.map((s) => this.caseRepo.create({ ...s, isActive: true })));
    this.logger.log(`Seeded ${toInsert.length} Madam Karmen case(s).`);
  }

  private async seedInterrogations() {
    const existing = await this.interrogationRepo.find({ select: ['question'] });
    const existingQuestions = new Set(existing.map((q) => q.question));
    const toInsert = KARMEN_INTERROGATION_SEED.filter((q) => !existingQuestions.has(q.question));
    if (toInsert.length === 0) return;

    await this.interrogationRepo.save(
      toInsert.map((q) => this.interrogationRepo.create({ ...q, isActive: true })),
    );
    this.logger.log(`Seeded ${toInsert.length} Madam Karmen interrogation question(s).`);
  }
}
