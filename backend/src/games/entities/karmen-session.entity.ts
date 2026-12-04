import type { ClueField, KarmenSettings } from '../karmen-rules';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum KarmenSessionStatus {
  IN_PROGRESS = 'in_progress',
  WON = 'won', // tracked Madam Karmen through all 10 cases
  LOST = 'lost', // ran out of leads
  QUIT = 'quit',
}

export type KarmenPhase = 'round' | 'final';
export type KarmenEndReason = 'arrested' | 'out_of_leads' | 'chase_failed' | 'walked_away' | 'abandoned';

// What is on screen right now: the clue type and the option regions (keys), shuffled.
export interface KarmenClueState {
  clueField: ClueField;
  choiceKeys: string[];
  /** The player has revealed this clue's hint (looking again is free). */
  hinted?: boolean;
}

// The final chase: a burst of clues about one state against a single clock.
export interface KarmenFinalState {
  clueFields: ClueField[];
  index: number; // clue being asked
  correct: number;
  startedAt: string; // ISO — the server-side clock
}

// One row per question the player faced — the raw material for the dashboard summary.
export interface KarmenAnswerLogEntry {
  index: number;
  phase: KarmenPhase;
  caseId: string;
  regionKey: string;
  clueField: ClueField;
  chosenKey: string | null; // null = ran out of time or skipped
  isCorrect: boolean;
  timedOut: boolean;
  skipped: boolean;
  secondsLeft: number;
  points: number;
}

@Entity('karmen_sessions')
@Index(['userId', 'createdAt'])
export class KarmenSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'enum', enum: KarmenSessionStatus, default: KarmenSessionStatus.IN_PROGRESS })
  status!: KarmenSessionStatus;

  // The 10 cases for this playthrough, in order — fixed at session
  // start (see GAME_LENGTH in the prototype) so anti-cramming is real:
  // a fresh random draw from the full admin-managed case pool every
  // single game, never a fixed sequence.
  @Column({ type: 'uuid', array: true })
  caseSequence!: string[];

  @Column({ type: 'int', default: 0 })
  currentIndex!: number;

  @Column({ type: 'jsonb', nullable: true })
  currentClue: KarmenClueState | null;

  // Rules frozen at game start so an admin edit can't change a game in progress.
  @Column({ type: 'jsonb', nullable: true })
  config: KarmenSettings | null;

  @Column({ type: 'varchar', length: 10, default: 'round' })
  phase!: KarmenPhase;

  // Clue type planned for each normal round.
  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  cluePlan!: ClueField[];

  @Column({ type: 'timestamptz', nullable: true })
  roundIssuedAt: Date | null;

  // Set when the map intro closes (POST begin) — the clock for the current clue.
  @Column({ type: 'timestamptz', nullable: true })
  timerStartedAt: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  finalChase: KarmenFinalState | null;

  @Column({ type: 'boolean', default: false })
  interrogationOpen!: boolean;

  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  usedInterrogationIds!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  answerLog!: KarmenAnswerLogEntry[];

  @Column({ type: 'int', default: 0 })
  correctCount!: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  endReason: KarmenEndReason | null;

  @Column({ type: 'int', default: 0 })
  score!: number;

  @Column({ type: 'int', default: 3 })
  leads!: number;

  @Column({ type: 'int', default: 0 })
  streak!: number;

  @Column({ type: 'int', default: 3 })
  hintsLeft!: number;

  @Column({ type: 'int', default: 0 })
  interrogationsUsed!: number;

  @Column({ type: 'boolean', default: false })
  interrogationReady!: boolean;

  @Column({ type: 'uuid', nullable: true })
  pendingInterrogationId: string | null;

  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  achievements!: string[];

  @Column({ type: 'int', default: 0 })
  xpEarned!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}
