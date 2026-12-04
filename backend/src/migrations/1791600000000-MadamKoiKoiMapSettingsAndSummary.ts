import { MigrationInterface, QueryRunner } from 'typeorm';

// Where is Madam Koi Koi? (formerly Madam Karmen) — admin-controlled game.
//
//  * karmen_regions     the map: every state's boundary path + pin point
//  * karmen_artifacts   artifacts recovered through the game
//  * karmen_witnesses   the people "reporting" each clue
//  * game_karmen_settings  single row of admin settings (lazily written)
//  * karmen_cases       + regionKey (which map region), + wrongAnswers (decoys)
//  * karmen_interrogation_questions  + witnessSvg
//  * karmen_sessions    + config snapshot, server clock, final chase state,
//                       answer log and end reason (the dashboard summary)
//
// Idempotent (IF NOT EXISTS), like the other migrations. Content rows
// (regions, artifacts, witnesses, case links) are filled by KarmenSeedService
// on boot, which only fills EMPTY fields so admin edits are never overwritten.
export class MadamKoiKoiMapSettingsAndSummary1791600000000 implements MigrationInterface {
  name = 'MadamKoiKoiMapSettingsAndSummary1791600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "karmen_regions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "key" character varying(60) NOT NULL,
        "name" character varying(100) NOT NULL,
        "zone" character varying(2) NOT NULL,
        "path" text NOT NULL,
        "cx" double precision NOT NULL,
        "cy" double precision NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_karmen_regions" PRIMARY KEY ("id")
      )
    `);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_karmen_regions_key" ON "karmen_regions" ("key")`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_karmen_regions_name" ON "karmen_regions" ("name")`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS "karmen_artifacts" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" character varying(100) NOT NULL,
        "iconSvg" text,
        "sortOrder" integer NOT NULL DEFAULT 0,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_karmen_artifacts" PRIMARY KEY ("id")
      )
    `);
    await q.query(`
      CREATE TABLE IF NOT EXISTS "karmen_witnesses" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "label" character varying(100) NOT NULL,
        "avatarSvg" text,
        "sortOrder" integer NOT NULL DEFAULT 0,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_karmen_witnesses" PRIMARY KEY ("id")
      )
    `);
    await q.query(`
      CREATE TABLE IF NOT EXISTS "game_karmen_settings" (
        "id" character varying(60) NOT NULL DEFAULT 'where-is-madam-koi-koi',
        "config" jsonb NOT NULL DEFAULT '{}',
        "updatedById" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_game_karmen_settings" PRIMARY KEY ("id")
      )
    `);

    await q.query(`ALTER TABLE "karmen_cases" ADD COLUMN IF NOT EXISTS "regionKey" character varying(60)`);
    await q.query(`ALTER TABLE "karmen_cases" ADD COLUMN IF NOT EXISTS "wrongAnswers" character varying[] NOT NULL DEFAULT '{}'`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_karmen_cases_regionKey" ON "karmen_cases" ("regionKey") WHERE "regionKey" IS NOT NULL`,
    );
    await q.query(`ALTER TABLE "karmen_interrogation_questions" ADD COLUMN IF NOT EXISTS "witnessSvg" text`);

    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "config" jsonb`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "phase" character varying(10) NOT NULL DEFAULT 'round'`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "cluePlan" character varying[] NOT NULL DEFAULT '{}'`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "roundIssuedAt" TIMESTAMPTZ`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "timerStartedAt" TIMESTAMPTZ`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "finalChase" jsonb`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "interrogationOpen" boolean NOT NULL DEFAULT false`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "usedInterrogationIds" uuid[] NOT NULL DEFAULT '{}'`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "answerLog" jsonb NOT NULL DEFAULT '[]'`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "correctCount" integer NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE "karmen_sessions" ADD COLUMN IF NOT EXISTS "endReason" character varying(20)`);

    // The stored shape of a game's on-screen options changed (case ids -> map region keys),
    // so games still open from before this release can't be resumed: close them.
    await q.query(`
      UPDATE "karmen_sessions"
      SET "status" = 'quit', "endedAt" = now(), "endReason" = 'abandoned'
      WHERE "status" = 'in_progress' AND "config" IS NULL
    `);
    // Old finished games: give them an end reason from their status.
    await q.query(`
      UPDATE "karmen_sessions" SET "endReason" = CASE "status"
        WHEN 'won' THEN 'arrested' WHEN 'lost' THEN 'out_of_leads' WHEN 'quit' THEN 'walked_away' END
      WHERE "endReason" IS NULL AND "status" IN ('won', 'lost', 'quit')
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const c of ['endReason', 'correctCount', 'answerLog', 'usedInterrogationIds', 'interrogationOpen', 'finalChase', 'timerStartedAt', 'roundIssuedAt', 'cluePlan', 'phase', 'config']) {
      await q.query(`ALTER TABLE "karmen_sessions" DROP COLUMN IF EXISTS "${c}"`);
    }
    await q.query(`ALTER TABLE "karmen_interrogation_questions" DROP COLUMN IF EXISTS "witnessSvg"`);
    await q.query(`DROP INDEX IF EXISTS "IDX_karmen_cases_regionKey"`);
    await q.query(`ALTER TABLE "karmen_cases" DROP COLUMN IF EXISTS "wrongAnswers"`);
    await q.query(`ALTER TABLE "karmen_cases" DROP COLUMN IF EXISTS "regionKey"`);
    await q.query(`DROP TABLE IF EXISTS "game_karmen_settings"`);
    await q.query(`DROP TABLE IF EXISTS "karmen_witnesses"`);
    await q.query(`DROP TABLE IF EXISTS "karmen_artifacts"`);
    await q.query(`DROP TABLE IF EXISTS "karmen_regions"`);
  }
}
