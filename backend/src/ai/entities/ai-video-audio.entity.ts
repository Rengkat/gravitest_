import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

// The narration audio for one lesson in one voice: one URL per step, in step order. Kept separate from the
// lesson so changing the voice just generates new audio — the script is never touched.
//   voiceKey  identifies the voice AND its settings, so editing a preset (new voice, model, speed) makes the
//             old audio stale automatically.
//   textHash  identifies the narration text, so a regenerated script never plays old audio.
@Entity('ai_video_audio')
@Index('UQ_ai_video_audio_lesson_voice', ['lessonId', 'voiceKey'], {
  unique: true,
})
export class AiVideoAudio {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  lessonId: string;

  @Column({ type: 'varchar', length: 80 })
  voiceKey: string;

  @Column({ type: 'varchar', length: 40 })
  textHash: string;

  @Column({ type: 'jsonb' })
  urls: string[];

  @CreateDateColumn()
  createdAt: Date;
}
