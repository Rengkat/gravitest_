import { MigrationInterface, QueryRunner } from 'typeorm';

// Sabi Video narration voices:
//   • ai_voice_presets — the voices an admin sets up (provider, voice id, model, speed, optional exam scope).
//   • ai_video_audio   — per-lesson, per-voice narration audio URLs (one per step), generated lazily.
// Idempotent, like the other migrations.
export class AddSabiVideoVoices1791700000000 implements MigrationInterface {
  name = 'AddSabiVideoVoices1791700000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS "ai_voice_presets" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "name" character varying(60) NOT NULL,
        "provider" character varying(20) NOT NULL,
        "voiceId" character varying(120) NOT NULL,
        "model" character varying(80),
        "speed" numeric(3,2) NOT NULL DEFAULT 1,
        "examType" character varying(30),
        "isDefault" boolean NOT NULL DEFAULT false,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_voice_presets" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_voice_presets_scope" ON "ai_voice_presets" ("examType", "isDefault", "isActive")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "ai_video_audio" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "lessonId" uuid NOT NULL,
        "voiceKey" character varying(80) NOT NULL,
        "textHash" character varying(40) NOT NULL,
        "urls" jsonb NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_video_audio" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_video_audio_lesson_voice" ON "ai_video_audio" ("lessonId", "voiceKey")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "ai_video_audio"`);
    await q.query(`DROP TABLE IF EXISTS "ai_voice_presets"`);
  }
}
