import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { LessonScript } from '../video/video-lesson.schema';

// One whiteboard lesson per question (or per sub-question of a theory question), shared by every student (like AiExplanationCache). The first
// student to ask pays for the AI call; everyone after gets it instantly. It is deliberately NOT keyed by
// the student's answer: a lesson teaches the method and covers the wrong options for everyone, which is
// what makes the cache worth having.
@Entity('ai_video_lessons')
@Index('UQ_ai_video_lessons_question_part', ['questionId', 'partPath'], { unique: true })
export class AiVideoLesson {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  questionId: string;

  // '' = the whole question (MCQ, or a theory question taught as a whole). Otherwise the dot-path of the ONE
  // sub-question this lesson teaches, so part (b) never gets part (a)'s lesson.
  @Column({ type: 'varchar', length: 200, default: '' })
  partPath: string;

  // Validated LessonScript (see video-lesson.schema.ts).
  @Column({ type: 'jsonb' })
  script: LessonScript;

  @Column({ type: 'varchar', nullable: true })
  modelId: string | null;

  // True when the model was shown the question's image(s). Rows without it are not reused for
  // questions that have images (the lesson was written blind to the diagram).
  @Column({ type: 'boolean', default: false })
  visionUsed: boolean;

  // Lets a future script format retire old rows without guessing from their content.
  @Column({ type: 'int', default: 1 })
  schemaVersion: number;

  @Column({ type: 'int', default: 0 })
  hitCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
