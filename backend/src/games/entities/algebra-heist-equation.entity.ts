import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { HeistClass } from '../algebra-heist-rules';

// One door in Biodun's Algebra Heist: an equation, the ordered steps that solve it (each step is a
// tile the player drags into a slot) and the wrong tiles mixed in with them. Admin-managed, so the
// bank can grow without a deploy; shipped rows carry a seedKey so a retired one is never re-created.
@Entity('algebra_heist_equations')
@Index(['classLevel', 'room', 'isActive'])
export class AlgebraHeistEquation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 6 })
  classLevel!: HeistClass;

  // 1-based room the equation is dealt in (rooms get harder).
  @Column({ type: 'int' })
  room!: number;

  @Column({ type: 'varchar', length: 80 })
  equation!: string;

  @Column({ type: 'jsonb' })
  steps!: string[];

  @Column({ type: 'jsonb' })
  distractors!: string[];

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 80, nullable: true })
  seedKey!: string | null;

  // Real play data, bumped as doors are dealt / solved / failed: feeds the admin "hardest equations" list.
  @Column({ type: 'int', default: 0 })
  timesServed!: number;

  @Column({ type: 'int', default: 0 })
  timesSolved!: number;

  @Column({ type: 'int', default: 0 })
  timesFailed!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
