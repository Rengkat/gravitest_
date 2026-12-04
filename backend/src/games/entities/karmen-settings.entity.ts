import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { KarmenSettings } from '../karmen-rules';

// Fixed key => one row, lazily written (same pattern as the Scholar settings).
// Reads merge the stored JSON over the defaults so older rows keep working.
export const KARMEN_SETTINGS_ID = 'where-is-madam-koi-koi';

@Entity('game_karmen_settings')
export class KarmenSettingsEntity {
  @PrimaryColumn({ type: 'varchar', length: 60, default: KARMEN_SETTINGS_ID })
  id!: string;

  @Column({ type: 'jsonb', default: {} })
  config!: Partial<KarmenSettings>;

  @Column({ type: 'uuid', nullable: true })
  updatedById!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
