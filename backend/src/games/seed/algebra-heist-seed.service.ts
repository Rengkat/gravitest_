import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AlgebraHeistEquation } from '../entities/algebra-heist-equation.entity';
import { ALGEBRA_HEIST_SEED } from './algebra-heist-seed-data';

export const heistSeedKey = (classLevel: string, equation: string) => `${classLevel}:${equation}`;

// Idempotent: every shipped equation exists exactly once, keyed by seedKey. An equation an admin
// retired keeps its row (isActive=false), so it is NOT resurrected on the next restart, and rows an
// admin authored are never touched.
@Injectable()
export class AlgebraHeistSeedService implements OnModuleInit {
  private readonly logger = new Logger(AlgebraHeistSeedService.name);

  constructor(@InjectRepository(AlgebraHeistEquation) private readonly repo: Repository<AlgebraHeistEquation>) {}

  async onModuleInit() {
    try {
      const existing = await this.repo.find({ select: ['seedKey'] });
      const have = new Set(existing.map((r) => r.seedKey).filter((k): k is string => !!k));
      const missing = ALGEBRA_HEIST_SEED.filter((r) => !have.has(heistSeedKey(r.classLevel, r.equation)));
      if (!missing.length) return;
      for (let i = 0; i < missing.length; i += 100) {
        await this.repo.save(
          missing.slice(i, i + 100).map((r) =>
            this.repo.create({
              classLevel: r.classLevel,
              room: r.room,
              equation: r.equation,
              steps: r.steps,
              distractors: r.distractors,
              seedKey: heistSeedKey(r.classLevel, r.equation),
              isActive: true,
            }),
          ),
        );
      }
      this.logger.log(`Seeded ${missing.length} Algebra Heist equation(s).`);
    } catch (err) {
      // Never block boot over seed content (e.g. the table is not migrated yet).
      this.logger.error(`Algebra Heist seeding skipped: ${(err as Error).message}`);
    }
  }
}
