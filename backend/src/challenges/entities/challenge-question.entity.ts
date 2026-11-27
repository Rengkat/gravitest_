import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { QuestionSnapshot } from '../challenge.types';

// One question inside one challenge. `snapshot` is the frozen copy that students see and that answers are
// graded against; `questionId` points back at the bank for the admin's reference only.
@Entity('challenge_questions')
@Index('UQ_challenge_questions_challenge_question', ['challengeId', 'questionId'], { unique: true })
@Index('IDX_challenge_questions_order', ['challengeId', 'position'])
export class ChallengeQuestion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  challengeId: string;

  @Column({ type: 'uuid' })
  questionId: string;

  @Column({ type: 'int' })
  position: number;

  @Column({ type: 'jsonb' })
  snapshot: QuestionSnapshot;
}
