import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { HeistClass, HeistSettings } from '../algebra-heist-rules';

export enum HeistSessionStatus {
  IN_PROGRESS = 'in_progress',
  WON = 'won', // escaped through the last room
  LOST = 'lost', // caught by the monster
  QUIT = 'quit',
}

export type HeistEndReasonDb = 'escaped' | 'caught_wrong_tiles' | 'caught_timeouts' | 'walked_away' | 'abandoned';

// One entry per door that was finished, solved or failed: the raw material for analytics.
export interface HeistDoorLogEntry {
  room: number;
  door: number;
  equationId: string;
  solved: boolean;
  wrongTiles: number;
  timedOut: boolean;
  secondsLeft: number;
  points: number;
}

@Entity('algebra_heist_sessions')
@Index(['userId', 'createdAt'])
@Index(['status', 'createdAt'])
export class AlgebraHeistSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 6 })
  classLevel!: HeistClass;

  @Column({ type: 'varchar', length: 20, default: HeistSessionStatus.IN_PROGRESS })
  status!: HeistSessionStatus;

  // Rules frozen at start so an admin edit mid-game can't change the clock or limits under a player.
  @Column({ type: 'jsonb', nullable: true })
  config!: HeistSettings | null;

  // 0-based room being played, and the equations (one per door) dealt for it, in door order.
  @Column({ type: 'int', default: 0 })
  roomIndex!: number;

  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  equationIds!: string[];

  // Which doors of the current room are open.
  @Column({ type: 'boolean', array: true, default: () => "'{}'" })
  doorsSolved!: boolean[];

  @Column({ type: 'int', default: 0 })
  currentDoor!: number;

  // The current door: filled slots (null = empty), the remaining tile bank, wrong tiles so far.
  @Column({ type: 'jsonb', default: () => "'[]'" })
  slots!: (string | null)[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  tiles!: string[];

  @Column({ type: 'int', default: 0 })
  wrongTries!: number;

  // Server-side clock for the current door; penalties (wrong tile, hint) count as extra elapsed seconds.
  @Column({ type: 'timestamptz', nullable: true })
  doorStartedAt!: Date | null;

  @Column({ type: 'int', default: 0 })
  doorLimitSec!: number;

  @Column({ type: 'int', default: 0 })
  doorPenaltySec!: number;

  // The current door had a wrong tile or timed out: its solve doesn't extend the streak.
  @Column({ type: 'boolean', default: false })
  doorDirty!: boolean;

  @Column({ type: 'int', default: 0 })
  score!: number;

  @Column({ type: 'int', default: 0 })
  streak!: number;

  @Column({ type: 'int', default: 0 })
  bestStreak!: number;

  @Column({ type: 'int', default: 0 })
  timeouts!: number;

  @Column({ type: 'int', default: 0 })
  wrongTiles!: number;

  @Column({ type: 'int', default: 0 })
  hintsUsed!: number;

  @Column({ type: 'int', default: 0 })
  doorsSolvedTotal!: number;

  @Column({ type: 'int', default: 0 })
  roomsCleared!: number;

  // Every equation dealt this game (so later rooms never repeat one).
  @Column({ type: 'uuid', array: true, default: () => "'{}'" })
  dealtIds!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  doorLog!: HeistDoorLogEntry[];

  @Column({ type: 'varchar', length: 24, nullable: true })
  endReason!: HeistEndReasonDb | null;

  @Column({ type: 'int', default: 0 })
  xpEarned!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt!: Date | null;

  @UpdateDateColumn()
  updatedAt!: Date;
}
