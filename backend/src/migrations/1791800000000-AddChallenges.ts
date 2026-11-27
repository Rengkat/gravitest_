import { MigrationInterface, QueryRunner } from 'typeorm';

// Challenges (competitions): the challenge, its frozen questions, and each student's entry.
// Idempotent, like the other migrations (the app may already have created these at boot when `synchronize` is on).
export class AddChallenges1791800000000 implements MigrationInterface {
  name = 'AddChallenges1791800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS "challenges" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "title" character varying(120) NOT NULL,
        "description" text,
        "cadence" character varying(20) NOT NULL DEFAULT 'one_off',
        "examType" character varying(30),
        "subject" character varying(60),
        "status" character varying(20) NOT NULL DEFAULT 'draft',
        "theme" character varying(12) NOT NULL DEFAULT 'emerald',
        "registrationOpensAt" TIMESTAMP WITH TIME ZONE,
        "startsAt" TIMESTAMP WITH TIME ZONE,
        "endsAt" TIMESTAMP WITH TIME ZONE,
        "durationMinutes" integer NOT NULL DEFAULT 30,
        "minTier" character varying(20),
        "maxParticipants" integer,
        "audience" character varying(10) NOT NULL DEFAULT 'targeted',
        "pointsPerCorrect" numeric(6,2) NOT NULL DEFAULT 1,
        "penaltyPerWrong" numeric(6,2) NOT NULL DEFAULT 0,
        "shuffleQuestions" boolean NOT NULL DEFAULT true,
        "shuffleOptions" boolean NOT NULL DEFAULT true,
        "leaderboardVisibility" character varying(12) NOT NULL DEFAULT 'live',
        "prizes" jsonb NOT NULL DEFAULT '[]',
        "prizeNote" text,
        "recurrence" character varying(10) NOT NULL DEFAULT 'none',
        "autoPick" jsonb,
        "questionCount" integer NOT NULL DEFAULT 0,
        "participantCount" integer NOT NULL DEFAULT 0,
        "submittedCount" integer NOT NULL DEFAULT 0,
        "notified" jsonb NOT NULL DEFAULT '{}',
        "createdBy" uuid,
        "nextOccurrenceId" uuid,
        "previousOccurrenceId" uuid,
        "publishedAt" TIMESTAMP WITH TIME ZONE,
        "finalizedAt" TIMESTAMP WITH TIME ZONE,
        "cancelledAt" TIMESTAMP WITH TIME ZONE,
        "cancelReason" text,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_challenges" PRIMARY KEY ("id")
      )`);
    await q.query(`CREATE INDEX IF NOT EXISTS "IDX_challenges_status_starts" ON "challenges" ("status", "startsAt")`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS "challenge_questions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "challengeId" uuid NOT NULL,
        "questionId" uuid NOT NULL,
        "position" integer NOT NULL,
        "snapshot" jsonb NOT NULL,
        CONSTRAINT "PK_challenge_questions" PRIMARY KEY ("id")
      )`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_challenge_questions_challenge_question" ON "challenge_questions" ("challengeId", "questionId")`);
    await q.query(`CREATE INDEX IF NOT EXISTS "IDX_challenge_questions_order" ON "challenge_questions" ("challengeId", "position")`);

    await q.query(`
      CREATE TABLE IF NOT EXISTS "challenge_entries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "challengeId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'joined',
        "startedAt" TIMESTAMP WITH TIME ZONE,
        "deadlineAt" TIMESTAMP WITH TIME ZONE,
        "submittedAt" TIMESTAMP WITH TIME ZONE,
        "score" numeric(8,2) NOT NULL DEFAULT 0,
        "correctCount" integer NOT NULL DEFAULT 0,
        "wrongCount" integer NOT NULL DEFAULT 0,
        "unansweredCount" integer NOT NULL DEFAULT 0,
        "timeTakenSec" integer,
        "rank" integer,
        "questionOrder" jsonb,
        "optionOrder" jsonb,
        "answers" jsonb NOT NULL DEFAULT '{}',
        "integrity" jsonb NOT NULL DEFAULT '{}',
        "prizeRank" integer,
        "prizeStatus" character varying(10) NOT NULL DEFAULT 'none',
        "prizeNote" text,
        "claimContact" character varying(120),
        "disqualifyReason" text,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_challenge_entries" PRIMARY KEY ("id")
      )`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_challenge_entries_challenge_user" ON "challenge_entries" ("challengeId", "userId")`);
    await q.query(`CREATE INDEX IF NOT EXISTS "IDX_challenge_entries_ranking" ON "challenge_entries" ("challengeId", "status", "score")`);
    await q.query(`CREATE INDEX IF NOT EXISTS "IDX_challenge_entries_user" ON "challenge_entries" ("userId")`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "challenge_entries"`);
    await q.query(`DROP TABLE IF EXISTS "challenge_questions"`);
    await q.query(`DROP TABLE IF EXISTS "challenges"`);
  }
}
