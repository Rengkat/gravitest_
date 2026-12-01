import { MigrationInterface, QueryRunner } from 'typeorm';

// Who Wants to Be a Scholar — admin-controlled settings + per-game summaries.
//
//  1. game_scholar_settings: single row (fixed key) holding everything the
//     admin configures (rounds, timer, prize ladder, milestones, lifelines...).
//     Lazily created by the app; reads merge the stored JSON over defaults, so
//     no seed row is needed here.
//  2. game_sessions: config snapshot (rules frozen at game start), the
//     server-side question clock, lifeline hint state, a per-question answer
//     log and an end reason — what the student dashboard's "games played"
//     summary is built from.
//
// Idempotent (IF NOT EXISTS), like the other migrations.
export class ScholarAdminSettingsAndGameSummary1791500000000 implements MigrationInterface {
  name = 'ScholarAdminSettingsAndGameSummary1791500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "game_scholar_settings" (
        "id" character varying(60) NOT NULL DEFAULT 'who-wants-to-be-a-scholar',
        "config" jsonb NOT NULL DEFAULT '{}',
        "updatedById" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_game_scholar_settings" PRIMARY KEY ("id")
      )
    `);

    await q.query(`ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "currentHints" jsonb`);
    await q.query(`ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "config" jsonb`);
    await q.query(`ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "questionStartedAt" TIMESTAMPTZ`);
    await q.query(`ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "answerLog" jsonb NOT NULL DEFAULT '[]'`);
    await q.query(`ALTER TABLE "game_sessions" ADD COLUMN IF NOT EXISTS "endReason" character varying(20)`);

    // Old finished games: give them an end reason from their status so they read
    // properly in the new summary ('lost' may have been a timeout; that was never recorded).
    await q.query(`
      UPDATE "game_sessions" SET "endReason" = CASE "status"
        WHEN 'won' THEN 'jackpot'
        WHEN 'lost' THEN 'wrong'
        WHEN 'quit' THEN 'walked_away'
      END
      WHERE "endReason" IS NULL AND "status" IN ('won', 'lost', 'quit')
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "game_sessions" DROP COLUMN IF EXISTS "endReason"`);
    await q.query(`ALTER TABLE "game_sessions" DROP COLUMN IF EXISTS "answerLog"`);
    await q.query(`ALTER TABLE "game_sessions" DROP COLUMN IF EXISTS "questionStartedAt"`);
    await q.query(`ALTER TABLE "game_sessions" DROP COLUMN IF EXISTS "config"`);
    await q.query(`ALTER TABLE "game_sessions" DROP COLUMN IF EXISTS "currentHints"`);
    await q.query(`DROP TABLE IF EXISTS "game_scholar_settings"`);
  }
}
