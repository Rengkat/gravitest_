import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum WordConnectSessionStatus {
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed', // played through every level in the subject
  QUIT = 'quit',
}

@Entity('word_connect_sessions')
@Index(['userId', 'createdAt'])
export class WordConnectSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 50 })
  subjectKey!: string;

  @Column({
    type: 'enum',
    enum: WordConnectSessionStatus,
    default: WordConnectSessionStatus.IN_PROGRESS,
  })
  status!: WordConnectSessionStatus;

  // The shuffled puzzle order for this playthrough — fixed at session
  // start so "next level" is unambiguous across requests, and reshuffled
  // fresh every new game so the level order is never memorizable.
  @Column({ type: 'uuid', array: true })
  puzzleSequence!: string[];

  @Column({ type: 'int', default: 0 })
  currentIndex!: number;

  // Words already solved in the CURRENT puzzle, by uppercase word text.
  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  solvedWords!: string[];

  @Column({ type: 'int', default: 3 })
  lives!: number;

  @Column({ type: 'int', default: 0 })
  cash!: number;

  @Column({ type: 'int', default: 0 })
  totalWordsSolved!: number;

  @Column({ type: 'int', default: 0 })
  xpEarned!: number;

  // Levels where every word was solved before the hearts ran out.
  @Column({ type: 'int', default: 0 })
  levelsCleared!: number;

  @Column({ type: 'int', default: 0 })
  wrongAttempts!: number;

  // Words revealed because the player ran out of hearts.
  @Column({ type: 'int', default: 0 })
  wordsMissed!: number;

  // The rules in force when this game started (hearts, rewards). Snapshotted
  // so an admin tweaking settings never changes a game already in progress.
  // Null on rows from before this existed → current defaults apply.
  @Column({ type: 'jsonb', nullable: true })
  rules!: { livesPerLevel: number; baseReward: number; perfectBonus: number } | null;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}
