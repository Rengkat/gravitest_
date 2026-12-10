import { MigrationInterface, QueryRunner } from 'typeorm';

// Biodun's Algebra Heist: the equation bank (admin-managed) and one row per game played.
// Idempotent (IF NOT EXISTS) so it is safe on a database that was already synchronised in dev.
export class AddAlgebraHeist1792000000000 implements MigrationInterface {
  name = 'AddAlgebraHeist1792000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "algebra_heist_equations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "classLevel" character varying(6) NOT NULL,
        "room" integer NOT NULL,
        "equation" character varying(80) NOT NULL,
        "steps" jsonb NOT NULL,
        "distractors" jsonb NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "seedKey" character varying(80),
        "timesServed" integer NOT NULL DEFAULT 0,
        "timesSolved" integer NOT NULL DEFAULT 0,
        "timesFailed" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_algebra_heist_equations" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_heist_eq_class_room_active" ON "algebra_heist_equations" ("classLevel", "room", "isActive")`,
    );
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_heist_eq_seed_key" ON "algebra_heist_equations" ("seedKey")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "algebra_heist_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "classLevel" character varying(6) NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'in_progress',
        "config" jsonb,
        "roomIndex" integer NOT NULL DEFAULT 0,
        "equationIds" uuid array NOT NULL DEFAULT '{}',
        "doorsSolved" boolean array NOT NULL DEFAULT '{}',
        "currentDoor" integer NOT NULL DEFAULT 0,
        "slots" jsonb NOT NULL DEFAULT '[]',
        "tiles" jsonb NOT NULL DEFAULT '[]',
        "wrongTries" integer NOT NULL DEFAULT 0,
        "doorStartedAt" TIMESTAMP WITH TIME ZONE,
        "doorLimitSec" integer NOT NULL DEFAULT 0,
        "doorPenaltySec" integer NOT NULL DEFAULT 0,
        "doorDirty" boolean NOT NULL DEFAULT false,
        "score" integer NOT NULL DEFAULT 0,
        "streak" integer NOT NULL DEFAULT 0,
        "bestStreak" integer NOT NULL DEFAULT 0,
        "timeouts" integer NOT NULL DEFAULT 0,
        "wrongTiles" integer NOT NULL DEFAULT 0,
        "hintsUsed" integer NOT NULL DEFAULT 0,
        "doorsSolvedTotal" integer NOT NULL DEFAULT 0,
        "roomsCleared" integer NOT NULL DEFAULT 0,
        "dealtIds" uuid array NOT NULL DEFAULT '{}',
        "doorLog" jsonb NOT NULL DEFAULT '[]',
        "endReason" character varying(24),
        "xpEarned" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "endedAt" TIMESTAMP WITH TIME ZONE,
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_algebra_heist_sessions" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_heist_sessions_user_created" ON "algebra_heist_sessions" ("userId", "createdAt")`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_heist_sessions_status_created" ON "algebra_heist_sessions" ("status", "createdAt")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "algebra_heist_sessions"`);
    await q.query(`DROP TABLE IF EXISTS "algebra_heist_equations"`);
  }
}
