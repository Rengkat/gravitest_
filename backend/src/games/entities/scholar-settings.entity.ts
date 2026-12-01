import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { ScholarSettings } from '../scholar-rules';

// Fixed key => one row, lazily created, race-safe (same pattern as
// PlatformAppearance). Holds everything the admin can configure for
// "Who Wants to Be a Scholar?"; ScholarSettingsService merges it over the
// defaults so rows written by an older version keep working.
export const SCHOLAR_SETTINGS_ID = 'who-wants-to-be-a-scholar';

@Entity('game_scholar_settings')
export class ScholarSettingsEntity {
  @PrimaryColumn({ type: 'varchar', length: 60, default: SCHOLAR_SETTINGS_ID })
  id!: string;

  @Column({ type: 'jsonb', default: {} })
  config!: Partial<ScholarSettings>;

  @Column({ type: 'uuid', nullable: true })
  updatedById!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
