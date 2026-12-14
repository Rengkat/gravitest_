import { MigrationInterface, QueryRunner } from 'typeorm';

// A theory/practical question has several sub-questions and each needs its own whiteboard lesson — before this,
// the single lesson cached per question was shown for every part. '' keeps every existing lesson as the
// whole-question lesson it already was.
export class VideoLessonPerPart1792500000000 implements MigrationInterface {
  name = 'VideoLessonPerPart1792500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "ai_video_lessons" ADD COLUMN IF NOT EXISTS "partPath" character varying(200) NOT NULL DEFAULT ''`);
    await q.query(`DROP INDEX IF EXISTS "UQ_ai_video_lessons_question"`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_video_lessons_question_part" ON "ai_video_lessons" ("questionId", "partPath")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "UQ_ai_video_lessons_question_part"`);
    // Keep one lesson per question (the whole-question one) so the old unique index can be rebuilt.
    await q.query(`DELETE FROM "ai_video_lessons" WHERE "partPath" <> ''`);
    await q.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_video_lessons_question" ON "ai_video_lessons" ("questionId")`);
    await q.query(`ALTER TABLE "ai_video_lessons" DROP COLUMN IF EXISTS "partPath"`);
  }
}
