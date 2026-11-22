import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import aiConfig from 'src/config/aiConfig';
import { StorageService } from 'src/storage/storage.service';
import {
  ElevenLabsTtsProvider,
  type ElevenLabsVoice,
} from './tts/elevenlabs-tts.provider';
import { OPENAI_VOICES, OpenAiTtsProvider } from './tts/openai-tts.provider';
import {
  TtsError,
  type TtsProvider,
  type TtsProviderId,
  type TtsResult,
} from './tts/tts.types';

export interface VoiceSettings {
  provider: string;
  voiceId: string;
  model?: string | null;
  speed?: number | null;
}

export interface TtsStatus {
  providers: Record<TtsProviderId, boolean>;
  /** Narration audio is stored in R2 and played from its public URL, so a public base URL must be set. */
  storagePublic: boolean;
  openaiVoices: readonly string[];
}

@Injectable()
export class AiTtsService {
  private readonly providers: Record<TtsProviderId, TtsProvider>;
  private readonly elevenlabs: ElevenLabsTtsProvider;

  constructor(
    @Inject(aiConfig.KEY) conf: ConfigType<typeof aiConfig>,
    private readonly storage: StorageService,
  ) {
    this.elevenlabs = new ElevenLabsTtsProvider(
      conf.elevenlabs.baseUrl,
      conf.elevenlabs.apiKey,
    );
    this.providers = {
      openai: new OpenAiTtsProvider(conf.openai.baseUrl, conf.openai.apiKey),
      elevenlabs: this.elevenlabs,
    };
  }

  status(): TtsStatus {
    return {
      providers: {
        openai: this.providers.openai.isConfigured(),
        elevenlabs: this.providers.elevenlabs.isConfigured(),
      },
      storagePublic: this.storage.hasPublicUrl(),
      openaiVoices: OPENAI_VOICES,
    };
  }

  providerFor(id: string): TtsProvider | null {
    return (this.providers as Record<string, TtsProvider>)[id] ?? null;
  }

  /** True when a lesson can actually be narrated with this voice: provider key set AND somewhere to serve the audio from. */
  canNarrate(provider: string): boolean {
    return (
      !!this.providerFor(provider)?.isConfigured() &&
      this.storage.hasPublicUrl()
    );
  }

  async synthesize(voice: VoiceSettings, text: string): Promise<TtsResult> {
    const provider = this.providerFor(voice.provider);
    if (!provider)
      throw new TtsError(
        `Unknown voice provider "${voice.provider}"`,
        'not_configured',
      );
    return provider.synthesize({
      text,
      voiceId: voice.voiceId,
      model: voice.model || provider.defaultModel,
      speed: voice.speed ?? 1,
    });
  }

  listElevenLabsVoices(): Promise<ElevenLabsVoice[]> {
    return this.elevenlabs.listVoices();
  }

  defaultModelFor(provider: string): string | null {
    return this.providerFor(provider)?.defaultModel ?? null;
  }
}
