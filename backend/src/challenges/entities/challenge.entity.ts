import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type {
  Audience,
  AutoPickFilters,
  Cadence,
  ChallengeStatus,
  LeaderboardVisibility,
  NotifiedFlags,
  PrizeTier,
  Recurrence,
  Theme,
} from '../challenge.types';

const num = { to: (v: number | null) => v, from: (v: string | number | null) => (v === null ? null : Number(v)) };

/**
 * A competition: a fixed set of multiple-choice questions from the question bank, a time window, a
 * per-student timer, a leaderboard and prizes. Created by an admin, joined by students.
 * Status and every flag are plain strings/jsonb so the lifecycle can grow without enum migrations.
 */
@Entity('challenges')
@Index('IDX_challenges_status_starts', ['status', 'startsAt'])
export class Challenge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  // Rules / intro shown on the challenge page (plain text, line breaks kept).
  @Column({ type: 'text', nullable: true })
  description: string | null;

  // How it recurs in the calendar — a label ("Monthly"), plus `recurrence` for auto-drafting the next one.
  @Column({ type: 'varchar', length: 20, default: 'one_off' })
  cadence: Cadence;

  // Tags that drive who is told about it and how it is labelled ("NECO Challenge", "Mathematics").
  @Column({ type: 'varchar', length: 30, nullable: true })
  examType: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  subject: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ChallengeStatus;

  // Card colour on the student hub.
  @Column({ type: 'varchar', length: 12, default: 'emerald' })
  theme: Theme;

  // null = open for registration as soon as it is published.
  @Column({ type: 'timestamptz', nullable: true })
  registrationOpensAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endsAt: Date | null;

  // Each student's own timer, started when THEY press Start.
  @Column({ type: 'int', default: 30 })
  durationMinutes: number;

  // Lowest plan allowed to join (null = every student).
  @Column({ type: 'varchar', length: 20, nullable: true })
  minTier: string | null;

  @Column({ type: 'int', nullable: true })
  maxParticipants: number | null;

  // 'targeted' = students preparing for this exam; 'all' = every student.
  @Column({ type: 'varchar', length: 10, default: 'targeted' })
  audience: Audience;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 1, transformer: num })
  pointsPerCorrect: number;

  @Column({ type: 'decimal', precision: 6, scale: 2, default: 0, transformer: num })
  penaltyPerWrong: number;

  @Column({ type: 'boolean', default: true })
  shuffleQuestions: boolean;

  @Column({ type: 'boolean', default: true })
  shuffleOptions: boolean;

  // 'live' = standings are visible while it runs; 'after_close' = a surprise until the end.
  @Column({ type: 'varchar', length: 12, default: 'live' })
  leaderboardVisibility: LeaderboardVisibility;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  prizes: PrizeTier[];

  @Column({ type: 'text', nullable: true })
  prizeNote: string | null;

  // Draft the next one automatically when this completes.
  @Column({ type: 'varchar', length: 10, default: 'none' })
  recurrence: Recurrence;

  // When set, the next occurrence's questions are drawn automatically with these filters.
  @Column({ type: 'jsonb', nullable: true })
  autoPick: AutoPickFilters | null;

  @Column({ type: 'int', default: 0 })
  questionCount: number;

  @Column({ type: 'int', default: 0 })
  participantCount: number;

  @Column({ type: 'int', default: 0 })
  submittedCount: number;

  // Which announcements/reminders were already sent (so each goes out once, even across several servers).
  @Column({ type: 'jsonb', default: () => `'{}'` })
  notified: NotifiedFlags;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ type: 'uuid', nullable: true })
  nextOccurrenceId: string | null;

  @Column({ type: 'uuid', nullable: true })
  previousOccurrenceId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  finalizedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'text', nullable: true })
  cancelReason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
