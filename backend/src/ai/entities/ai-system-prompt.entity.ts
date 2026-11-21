import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AIFeature } from 'src/common/enums/enums';

// Matches your SystemPromptConfig type. One (feature, examType) pair can have multiple
// prompt rows over time (version history) but only one isActive=true at
// once — AiPromptService resolves the active one at call time, preferring the row
// for the question's exam body and falling back to the general (examType = null) one.
@Entity('ai_system_prompts')
@Index(['feature', 'isActive'])
export class AiSystemPrompt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: AIFeature })
  feature: AIFeature;

  // null = the general prompt for the feature. Set to an ExamType value (e.g. 'waec', 'ican') to make
  // this the prompt used for that exam body only. Kept as a string, like AiConversation.examType.
  @Column({ type: 'varchar', nullable: true })
  examType: string | null;

  @Column('text')
  prompt: string;

  @Column({ default: 1 })
  version: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'varchar', nullable: true })
  createdBy: string | null; // User.id of the admin who wrote it

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
