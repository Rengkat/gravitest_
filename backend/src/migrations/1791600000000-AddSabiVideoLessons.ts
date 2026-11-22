import { MigrationInterface, QueryRunner } from 'typeorm';

// Sabi Video (animated whiteboard lessons):
//   • ai_video_lessons — one shared, cached lesson script per question.
//   • 'sabi_video' added to every Postgres enum that stores an AIFeature, so the new feature can be
//     logged, prompted and mapped to a model like the others.
//
// The 'ai_video' plan rule needs no migration: feature_access_rules.featureKey is a plain varchar and the
// rule row is seeded from FEATURE_CATALOG on boot. Likewise the model mapping is seeded on boot.
//
// IDEMPOTENT like the previous migrations (the app may already have created some of this at boot when
// `synchronize` is on). ALTER TYPE ... ADD VALUE inside a transaction needs PostgreSQL 12+; the new value
// is not used within this migration, so that is all it takes.
const AI_FEATURE_ENUMS = [
  'ai_system_prompts_feature_enum',
  'ai_conversations_feature_enum',
  'ai_essay_scores_feature_enum',
  'ai_usage_logs_feature_enum',
  'ai_feature_model_mappings_feature_enum',
];

export class AddSabiVideoLessons1791600000000 implements MigrationInterface {
  name = 'AddSabiVideoLessons1791600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    for (const type of AI_FEATURE_ENUMS) {
      await q.query(`DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = '${type}') THEN
          ALTER TYPE "${type}" ADD VALUE IF NOT EXISTS 'sabi_video';
        END IF;
      END $$`);
    }

    await q.query(`
      CREATE TABLE IF NOT EXISTS "ai_video_lessons" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "questionId" uuid NOT NULL,
        "script" jsonb NOT NULL,
        "modelId" character varying,
        "visionUsed" boolean NOT NULL DEFAULT false,
        "schemaVersion" integer NOT NULL DEFAULT 1,
        "hitCount" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_video_lessons" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_video_lessons_question" ON "ai_video_lessons" ("questionId")`,
    );
  }

  // Postgres cannot drop a value from an enum, so the 'sabi_video' enum values stay (harmless).
  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "ai_video_lessons"`);
  }
}
