import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { EntryStatus, PrizeStatus } from '../challenge.types';

const num = { to: (v: number | null) => v, from: (v: string | number | null) => (v === null ? null : Number(v)) };

// One student's participation in one challenge. A student has exactly one attempt per challenge.
@Entity('challenge_entries')
@Index('UQ_challenge_entries_challenge_user', ['challengeId', 'userId'], { unique: true })
@Index('IDX_challenge_entries_ranking', ['challengeId', 'status', 'score'])
@Index('IDX_challenge_entries_user', ['userId'])
export class ChallengeEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  challengeId: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 16, default: 'joined' })
  status: EntryStatus;

  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  // The server decides this when the student starts; the client only displays it.
  @Column({ type: 'timestamptz', nullable: true })
  deadlineAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0, transformer: num })
  score: number;

  @Column({ type: 'int', default: 0 })
  correctCount: number;

  @Column({ type: 'int', default: 0 })
  wrongCount: number;

  @Column({ type: 'int', default: 0 })
  unansweredCount: number;

  @Column({ type: 'int', nullable: true })
  timeTakenSec: number | null;

  // Final position, set when the challenge completes (unique per challenge).
  @Column({ type: 'int', nullable: true })
  rank: number | null;

  // This student's own question order (ChallengeQuestion ids) and, per question, their own option order
  // (original option labels). Stored so a refresh or a second device shows exactly the same attempt.
  @Column({ type: 'jsonb', nullable: true })
  questionOrder: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  optionOrder: Record<string, string[]> | null;

  // ChallengeQuestion id -> ORIGINAL option label the student picked.
  @Column({ type: 'jsonb', default: () => `'{}'` })
  answers: Record<string, string>;

  // Soft signals for the admin (never an automatic penalty — phones blur for innocent reasons).
  @Column({ type: 'jsonb', default: () => `'{}'` })
  integrity: { blur?: number };

  @Column({ type: 'int', nullable: true })
  prizeRank: number | null;

  @Column({ type: 'varchar', length: 10, default: 'none' })
  prizeStatus: PrizeStatus;

  // Admin's payout note ("Paid via bank transfer, ref 123").
  @Column({ type: 'text', nullable: true })
  prizeNote: string | null;

  // How the winner wants to be reached about the prize (phone / WhatsApp). Bank details are NOT collected here.
  @Column({ type: 'varchar', length: 120, nullable: true })
  claimContact: string | null;

  @Column({ type: 'text', nullable: true })
  disqualifyReason: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
