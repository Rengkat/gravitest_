import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WordConnectPuzzle } from '../entities/word-connect-puzzle.entity';
import { WordConnectSession } from '../entities/word-connect-session.entity';
import { LEGACY_SUBJECT_KEY_MAP, wordConnectSubjectMeta } from '../word-connect-subjects';
import { BuiltSeedPuzzle, originalSeedPuzzles } from './word-connect-seed-builder';
import { WORD_CONNECT_GENERATED } from './word-connect-generated';

// Idempotent. Guarantees every shipped puzzle exists exactly once, keyed by a
// stable `seedKey`, and never touches puzzles an admin authored. A shipped
// puzzle an admin retired (isActive=false) keeps its row, so it is NOT
// resurrected on the next restart.
@Injectable()
export class WordConnectSeedService implements OnModuleInit {
  private readonly logger = new Logger(WordConnectSeedService.name);

  constructor(
    @InjectRepository(WordConnectPuzzle)
    private readonly puzzleRepo: Repository<WordConnectPuzzle>,
    @InjectRepository(WordConnectSession)
    private readonly sessionRepo: Repository<WordConnectSession>,
  ) {}

  async onModuleInit() {
    await this.remapLegacySubjects();
    await this.backfillOriginalSeedKeys();
    await this.insertMissing();
  }

  /** The first prototype used made-up keys (math, science, geo…). */
  private async remapLegacySubjects() {
    for (const [legacy, real] of Object.entries(LEGACY_SUBJECT_KEY_MAP)) {
      if (legacy === real) continue; // english / history kept their keys
      const meta = wordConnectSubjectMeta(real);
      const r = await this.puzzleRepo
        .createQueryBuilder()
        .update(WordConnectPuzzle)
        .set({ subjectKey: real, subjectName: meta.name, icon: meta.icon, color: meta.color })
        .where('"subjectKey" = :legacy', { legacy })
        .execute();
      await this.sessionRepo
        .createQueryBuilder()
        .update(WordConnectSession)
        .set({ subjectKey: real })
        .where('"subjectKey" = :legacy', { legacy })
        .execute();
      if (r.affected) this.logger.log(`Remapped ${r.affected} puzzle(s) from "${legacy}" to "${real}".`);
    }
  }

  /** Puzzles seeded by the first version have no seedKey: claim them. */
  private async backfillOriginalSeedKeys() {
    const orphans = await this.puzzleRepo
      .createQueryBuilder('p')
      .where('p.seedKey IS NULL AND p.orderIndex < 5')
      .getMany();
    const originals = new Map(originalSeedPuzzles().map((o) => [`${o.subjectKey}:${o.orderIndex}`, o]));
    for (const p of orphans) {
      const match = originals.get(`${p.subjectKey}:${p.orderIndex}`);
      if (!match) continue;
      await this.puzzleRepo.update(p.id, { seedKey: match.seedKey });
    }
  }

  private generated(): BuiltSeedPuzzle[] {
    return WORD_CONNECT_GENERATED.map(([seedKey, subjectKey, difficulty, orderIndex, words]) => {
      const meta = wordConnectSubjectMeta(subjectKey);
      return {
        seedKey,
        subjectKey,
        subjectName: meta.name,
        icon: meta.icon,
        color: meta.color,
        orderIndex,
        difficulty,
        words: words.map(([word, dir, row, col, clue]) => ({ word, dir, row, col, clue })),
      };
    });
  }

  private async insertMissing() {
    const existing = await this.puzzleRepo.find({ select: ['seedKey'] });
    const have = new Set(existing.map((p) => p.seedKey).filter((k): k is string => !!k));
    const toInsert = [...originalSeedPuzzles(), ...this.generated()].filter(
      (p) => !have.has(p.seedKey),
    );
    if (!toInsert.length) return;

    for (let i = 0; i < toInsert.length; i += 100) {
      await this.puzzleRepo.save(
        toInsert.slice(i, i + 100).map((s) =>
          this.puzzleRepo.create({
            seedKey: s.seedKey,
            subjectKey: s.subjectKey,
            subjectName: s.subjectName,
            icon: s.icon,
            color: s.color,
            orderIndex: s.orderIndex,
            difficulty: s.difficulty,
            words: s.words,
            isActive: true,
          }),
        ),
      );
    }
    this.logger.log(`Seeded ${toInsert.length} Word Connect puzzle(s).`);
  }
}
