import { MigrationInterface, QueryRunner } from 'typeorm';

// Word Connect moves onto the app's real subjects and gains difficulty tiers,
// per-puzzle play counters, richer session analytics and admin-editable rules.
//
// No earlier migration created the Word Connect tables (they came from dev
// synchronize), so this one creates them if missing and then adds whatever
// is new — safe on a fresh database, a dev database and production alike.
// Legacy subject keys (math, science, geo, tech…) are remapped at startup by
// WordConnectSeedService, which also backfills puzzles.seedKey.
export class WordConnectOverhaul1791900000000 implements MigrationInterface {
  name = 'WordConnectOverhaul1791900000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      DO $$ BEGIN
        CREATE TYPE "word_connect_sessions_status_enum" AS ENUM ('in_progress', 'completed', 'quit');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await q.query(`
      CREATE TABLE IF NOT EXISTS "word_connect_puzzles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "subjectKey" character varying(50) NOT NULL,
        "subjectName" character varying(100) NOT NULL,
        "icon" character varying(10) NOT NULL DEFAULT '📚',
        "color" character varying(20) NOT NULL DEFAULT '#7eb8e8',
        "orderIndex" integer NOT NULL DEFAULT 0,
        "words" jsonb NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_word_connect_puzzles" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_d60940ca14551d8092a41a5636" ON "word_connect_puzzles" ("subjectKey", "isActive")`,
    );
    await q.query(`ALTER TABLE "word_connect_puzzles" ADD COLUMN IF NOT EXISTS "difficulty" character varying(10) NOT NULL DEFAULT 'medium'`);
    await q.query(`ALTER TABLE "word_connect_puzzles" ADD COLUMN IF NOT EXISTS "seedKey" character varying(80)`);
    await q.query(`ALTER TABLE "word_connect_puzzles" ADD COLUMN IF NOT EXISTS "timesPlayed" integer NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE "word_connect_puzzles" ADD COLUMN IF NOT EXISTS "timesCleared" integer NOT NULL DEFAULT 0`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_8d52097204e81cfea62dd564c1" ON "word_connect_puzzles" ("seedKey")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "word_connect_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "subjectKey" character varying(50) NOT NULL,
        "status" "word_connect_sessions_status_enum" NOT NULL DEFAULT 'in_progress',
        "puzzleSequence" uuid array NOT NULL,
        "currentIndex" integer NOT NULL DEFAULT 0,
        "solvedWords" character varying array NOT NULL DEFAULT '{}',
        "lives" integer NOT NULL DEFAULT 3,
        "cash" integer NOT NULL DEFAULT 0,
        "totalWordsSolved" integer NOT NULL DEFAULT 0,
        "xpEarned" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "endedAt" TIMESTAMP WITH TIME ZONE,
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_word_connect_sessions" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_523c6f3791dd056671cfa2a78c" ON "word_connect_sessions" ("userId", "createdAt")`,
    );
    await q.query(`ALTER TABLE "word_connect_sessions" ADD COLUMN IF NOT EXISTS "levelsCleared" integer NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE "word_connect_sessions" ADD COLUMN IF NOT EXISTS "wrongAttempts" integer NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE "word_connect_sessions" ADD COLUMN IF NOT EXISTS "wordsMissed" integer NOT NULL DEFAULT 0`);
    await q.query(`ALTER TABLE "word_connect_sessions" ADD COLUMN IF NOT EXISTS "rules" jsonb`);
    // Powers the monthly leaderboard + admin analytics date filters.
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_wc_sessions_status_created" ON "word_connect_sessions" ("status", "createdAt")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "game_settings" (
        "key" character varying(60) NOT NULL,
        "value" jsonb NOT NULL DEFAULT '{}',
        "updatedById" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_game_settings" PRIMARY KEY ("key")
      )`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "game_settings"`);
    await q.query(`DROP INDEX IF EXISTS "IDX_wc_sessions_status_created"`);
    for (const c of ['rules', 'wordsMissed', 'wrongAttempts', 'levelsCleared']) {
      await q.query(`ALTER TABLE "word_connect_sessions" DROP COLUMN IF EXISTS "${c}"`);
    }
    await q.query(`DROP INDEX IF EXISTS "IDX_8d52097204e81cfea62dd564c1"`);
    for (const c of ['timesCleared', 'timesPlayed', 'seedKey', 'difficulty']) {
      await q.query(`ALTER TABLE "word_connect_puzzles" DROP COLUMN IF EXISTS "${c}"`);
    }
  }
}
