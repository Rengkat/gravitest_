import { MigrationInterface, QueryRunner } from 'typeorm';

// Where is Madam Koi Koi?: optional alternative clue wordings per location (admin-managed).
export class KoiClueVariants1792100000000 implements MigrationInterface {
  name = 'KoiClueVariants1792100000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "karmen_cases" ADD COLUMN IF NOT EXISTS "clueVariants" jsonb NOT NULL DEFAULT '{}'`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "karmen_cases" DROP COLUMN IF EXISTS "clueVariants"`);
  }
}
