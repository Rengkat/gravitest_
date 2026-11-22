import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// A narration voice the admin has set up for Sabi Video. Each exam scope (examType = null means "every
// exam") has at most one default; a question's lesson is narrated by its exam's default if there is one,
// otherwise the general default, otherwise the student's own browser voice. Provider and examType are plain
// strings (not Postgres enums) so adding a provider or an exam needs no enum migration.
@Entity('ai_voice_presets')
@Index('IDX_ai_voice_presets_scope', ['examType', 'isDefault', 'isActive'])
export class AiVoicePreset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Admin-facing label, e.g. "Teacher Ada (warm)".
  @Column({ type: 'varchar', length: 60 })
  name: string;

  // 'openai' | 'elevenlabs'
  @Column({ type: 'varchar', length: 20 })
  provider: string;

  // OpenAI: a voice name ("nova"). ElevenLabs: the voice ID (including a cloned/custom voice's ID).
  @Column({ type: 'varchar', length: 120 })
  voiceId: string;

  // Null = the provider's default model.
  @Column({ type: 'varchar', length: 80, nullable: true })
  model: string | null;

  // 1 = natural pace; clamped to a teaching-friendly range per provider.
  @Column({
    type: 'decimal',
    precision: 3,
    scale: 2,
    default: 1,
    transformer: {
      to: (v: number) => v,
      from: (v: string | number) => Number(v),
    },
  })
  speed: number;

  // null = every exam; otherwise this voice is for that exam body only (e.g. a younger voice for BECE).
  @Column({ type: 'varchar', length: 30, nullable: true })
  examType: string | null;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
