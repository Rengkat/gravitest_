import { MigrationInterface, QueryRunner } from 'typeorm';

// ai_system_prompts.examType — lets an admin write a prompt for one exam body (WAEC, NECO, ICAN, ...).
//
// NULL (every existing row) means "the general prompt for this feature", which is exactly what those
// rows were, so nothing changes until an admin adds an exam-specific prompt. AiPromptService prefers the
// row matching the question's exam body and falls back to the general one.
//
// Idempotent, like the other migrations here.
export class AddExamTypeToSystemPrompts1791500000000 implements MigrationInterface {
  name = 'AddExamTypeToSystemPrompts1791500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "ai_system_prompts" ADD COLUMN IF NOT EXISTS "examType" character varying`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "ai_system_prompts" DROP COLUMN IF EXISTS "examType"`);
  }
}
