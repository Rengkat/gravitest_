import { MigrationInterface, QueryRunner } from 'typeorm';

// Streak now counts games / library videos / reading too: per-day points + raw engagement.
export class StudyActivityEngagement1792200000000 implements MigrationInterface {
  name = 'StudyActivityEngagement1792200000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "study_activities" ADD COLUMN IF NOT EXISTS "streakPoints" integer NOT NULL DEFAULT 0`,
    );
    await q.query(
      `ALTER TABLE "study_activities" ADD COLUMN IF NOT EXISTS "engagement" jsonb NOT NULL DEFAULT '{}'`,
    );
    // Past exam days already counted; give them full points so history stays consistent.
    await q.query(
      `UPDATE "study_activities" SET "streakPoints" = 100 WHERE "isStreakDay" = true AND "streakPoints" = 0`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "study_activities" DROP COLUMN IF EXISTS "engagement"`,
    );
    await q.query(
      `ALTER TABLE "study_activities" DROP COLUMN IF EXISTS "streakPoints"`,
    );
  }
}
