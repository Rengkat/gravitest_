import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Subject } from 'src/common/enums/enums';

export enum GameSlug {
  WHO_WANTS_TO_BE_A_SCHOLAR = 'who-wants-to-be-a-scholar',
  // Future games (Madam Karmen, Nigerian Trail, Word Connect, Algebra
  // Heist, etc.) get their own slug here once their prototypes land —
  // this entity is deliberately generic enough to carry any of them.
}

export enum GameSessionStatus {
  IN_PROGRESS = 'in_progress',
  WON = 'won', // reached the end of the question set
  LOST = 'lost', // answered wrong — walks away with the guaranteed prize
  QUIT = 'quit', // walked away voluntarily
}

// One row per question the player reached — the raw material for the
// per-game summary on the student's dashboard overview.
export interface ScholarAnswerLogEntry {
  index: number;
  questionId: string;
  selectedLabel: string | null; // null = ran out of time
  correctLabel: string | null;
  isCorrect: boolean;
  timedOut: boolean;
  timeTakenMs: number;
  lifelines: string[]; // lifelines used while this question was on screen
  prizeAfter: number; // prize held after this question resolved
  // Set when Skip swapped this slot's question for a spare.
  skippedQuestionId?: string;
}

export type GameEndReason = 'jackpot' | 'wrong' | 'timeout' | 'walked_away' | 'abandoned';

// Everything the rules need, frozen at session start so an admin edit
// mid-game can't change the prize ladder or timer under a player.
export interface ScholarSessionConfig {
  questionsPerGame: number;
  timePerQuestionSec: number;
  prizeLadder: number[];
  milestoneIndexes: number[];
  lifelines: { ll50: boolean; phone: boolean; crowd: boolean; skip: boolean };
  walkAwayPays: 'guaranteed' | 'current';
  xpPrizeDivisor: number;
  minXp: number;
}

// What a lifeline revealed for the question currently on screen. Stored so
// a page refresh can't re-roll a hint.
export interface ScholarCurrentHints {
  removed?: string[];
  phone?: { label: string; confidence: number };
  crowd?: Record<string, number>;
  // Lifelines used while this slot's question was on screen, and any
  // questions Skip swapped out — copied into the answer log on resolve.
  used?: string[];
  skipped?: string[];
}

export interface GameLifelinesUsed {
  ll50?: boolean;
  phone?: boolean;
  crowd?: boolean;
  skip?: boolean;
}

@Entity('game_sessions')
@Index(['userId', 'gameSlug', 'createdAt'])
export class GameSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'enum', enum: GameSlug })
  gameSlug!: GameSlug;

  @Column({ type: 'enum', enum: Subject })
  subject!: Subject;

  @Column({ type: 'enum', enum: GameSessionStatus, default: GameSessionStatus.IN_PROGRESS })
  status!: GameSessionStatus;

  // Ordered question IDs for this playthrough — fixed at session start so
  // "next question" always means the same thing even across requests.
  // Never sent to the client with correct answers attached; see
  // GamesService.sanitizeQuestion().
  @Column({ type: 'uuid', array: true })
  questionIds!: string[];

  // Index into questionIds of the question currently being answered.
  @Column({ type: 'int', default: 0 })
  currentIndex!: number;

  @Column({ type: 'jsonb', default: {} })
  lifelinesUsed!: GameLifelinesUsed;

  // Which two (wrong) option labels 50:50 removed for the current
  // question, if used — so a page refresh mid-question doesn't un-remove
  // them and let the student re-roll the lifeline's effect.
  @Column({ type: 'varchar', array: true, nullable: true })
  fiftyFiftyRemoved: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  currentHints: ScholarCurrentHints | null;

  @Column({ type: 'jsonb', nullable: true })
  config: ScholarSessionConfig | null;

  // When the current question was first shown — the server-side clock the
  // timer is enforced against.
  @Column({ type: 'timestamptz', nullable: true })
  questionStartedAt: Date | null;

  @Column({ type: 'jsonb', default: [] })
  answerLog!: ScholarAnswerLogEntry[];

  @Column({ type: 'varchar', length: 20, nullable: true })
  endReason: GameEndReason | null;

  @Column({ type: 'int', default: 0 })
  prizeWon!: number;

  @Column({ type: 'int', default: 0 })
  correctCount!: number;

  @Column({ type: 'int', default: 0 })
  xpEarned!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}
