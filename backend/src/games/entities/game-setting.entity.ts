import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

// Generic admin-editable settings, one row per game (key = game slug, e.g.
// 'word-connect'). Values are validated per game in code; the table itself
// stays schemaless so adding a game's settings never needs a migration.
@Entity('game_settings')
export class GameSetting {
  @PrimaryColumn({ type: 'varchar', length: 60 })
  key!: string;

  @Column({ type: 'jsonb', default: {} })
  value!: Record<string, unknown>;

  @Column({ type: 'uuid', nullable: true })
  updatedById!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
