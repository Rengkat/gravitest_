import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { AiVideoAudio } from './entities/ai-video-audio.entity';
import { AiTtsService } from './ai-tts.service';
import { AiVoiceService } from './ai-voice.service';
import type { AiVoicePreset } from './entities/ai-voice-preset.entity';
import type { LessonScript } from './video/video-lesson.schema';
import { StorageService } from 'src/storage/storage.service';

// A student should not stare at a spinner for audio. If narration is not ready within this window the
// lesson opens with the browser voice and the audio keeps generating for the next student.
const AUDIO_WAIT_MS = 15_000;
const CONCURRENCY = 4;
// After a provider failure, do not hammer it on every student's request.
const RETRY_AFTER_FAILURE_MS = 60_000;

const sha = (s: string, len: number) =>
  createHash('sha1').update(s).digest('hex').slice(0, len);

/** Identifies a voice AND its settings: editing a preset (voice, model, speed) invalidates its old audio. */
export function voiceKeyOf(
  p: Pick<AiVoicePreset, 'id' | 'provider' | 'voiceId' | 'model' | 'speed'>,
): string {
  return `${p.id}:${sha(`${p.provider}|${p.voiceId}|${p.model ?? ''}|${p.speed}`, 10)}`;
}

export function textHashOf(script: LessonScript): string {
  return sha(script.steps.map((s) => s.narration).join('\u241e'), 16);
}

function withUrls(script: LessonScript, urls: string[]): LessonScript {
  return {
    ...script,
    steps: script.steps.map((s, i) => ({ ...s, audioUrl: urls[i] ?? null })),
  };
}

function timeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error('audio not ready in time')),
      ms,
    );
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

@Injectable()
export class AiVideoAudioService {
  private readonly logger = new Logger(AiVideoAudioService.name);
  private readonly inflight = new Map<string, Promise<string[]>>();
  private readonly failedUntil = new Map<string, number>();
  // Overridable so tests can exercise the "too slow, play without it" path in milliseconds.
  private audioWaitMs = AUDIO_WAIT_MS;

  constructor(
    @InjectRepository(AiVideoAudio)
    private readonly audio: Repository<AiVideoAudio>,
    private readonly voices: AiVoiceService,
    private readonly tts: AiTtsService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Adds per-step narration audio to a lesson, in the voice the admin chose for this exam. NEVER throws and
   * never blocks the lesson: with no voice configured, no provider key, no public storage, a provider error
   * or a slow provider, the lesson simply plays with the student's browser voice.
   */
  async withAudio(
    lessonId: string,
    examType: string | null | undefined,
    script: LessonScript,
  ): Promise<LessonScript> {
    try {
      const voice = await this.voices.resolve(examType);
      if (!voice || !this.tts.canNarrate(voice.provider)) return script;

      const voiceKey = voiceKeyOf(voice);
      const textHash = textHashOf(script);

      const ready = await this.audio.findOne({ where: { lessonId, voiceKey } });
      if (
        ready &&
        ready.textHash === textHash &&
        ready.urls.length === script.steps.length
      ) {
        return withUrls(script, ready.urls);
      }

      const key = `${lessonId}:${voiceKey}:${textHash}`;
      if ((this.failedUntil.get(key) ?? 0) > Date.now()) return script;

      let pending = this.inflight.get(key);
      if (!pending) {
        pending = this.generate(lessonId, voice, voiceKey, textHash, script)
          .catch((err) => {
            this.failedUntil.set(key, Date.now() + RETRY_AFTER_FAILURE_MS);
            this.logger.error(
              `Narration audio failed for lesson ${lessonId} (${voice.provider}): ${(err as Error).message}`,
            );
            throw err;
          })
          .finally(() => this.inflight.delete(key));
        this.inflight.set(key, pending);
      }

      // Generation keeps going in the background if we stop waiting, so the NEXT student gets the audio.
      return withUrls(script, await timeout(pending, this.audioWaitMs));
    } catch {
      return script;
    }
  }

  private async generate(
    lessonId: string,
    voice: AiVoicePreset,
    voiceKey: string,
    textHash: string,
    script: LessonScript,
  ): Promise<string[]> {
    const urls: string[] = new Array(script.steps.length);
    let next = 0;

    // All-or-nothing: a lesson narrated half in one voice and half in the browser's would sound broken.
    const worker = async () => {
      while (next < script.steps.length) {
        const i = next++;
        const { audio, contentType } = await this.tts.synthesize(
          voice,
          script.steps[i].narration,
        );
        const up = await this.storage.uploadBuffer({
          folder: 'video-audio',
          originalName: `${lessonId}-${i}.mp3`,
          buffer: audio,
          contentType,
        });
        urls[i] = up.url;
      }
    };
    await Promise.all(
      Array.from(
        { length: Math.min(CONCURRENCY, script.steps.length) },
        worker,
      ),
    );

    // Replace any stale row for this lesson+voice (older text or settings), tolerating a concurrent writer.
    try {
      await this.audio.delete({ lessonId, voiceKey });
      await this.audio.save(
        this.audio.create({ lessonId, voiceKey, textHash, urls }),
      );
    } catch (err) {
      if ((err as { code?: string }).code !== '23505') throw err;
    }
    return urls;
  }
}
