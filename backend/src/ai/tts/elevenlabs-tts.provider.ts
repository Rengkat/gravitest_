import {
  TtsError,
  TtsProvider,
  TtsRequest,
  TtsResult,
  ttsFailure,
  ttsFetch,
} from './tts.types';

export interface ElevenLabsVoice {
  voiceId: string;
  name: string;
  /** "premade", "cloned", "professional", ... — lets the admin spot their own custom voices. */
  category: string | null;
  accent: string | null;
  description: string | null;
  previewUrl: string | null;
}

export class ElevenLabsTtsProvider implements TtsProvider {
  readonly id = 'elevenlabs' as const;
  // Fast and inexpensive; the admin can switch a preset to eleven_multilingual_v2 / eleven_v3 for richer delivery.
  readonly defaultModel = 'eleven_flash_v2_5';

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string | undefined,
  ) {}

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  private base(): string {
    return this.baseUrl.replace(/\/$/, '');
  }

  async synthesize(req: TtsRequest): Promise<TtsResult> {
    if (!this.apiKey)
      throw new TtsError(
        'ElevenLabs is not configured (ELEVENLABS_API_KEY)',
        'not_configured',
      );

    const voice_settings: Record<string, number> = {
      stability: 0.5,
      similarity_boost: 0.75,
    };
    if (req.speed !== 1) voice_settings.speed = req.speed;

    const res = await ttsFetch(
      `${this.base()}/text-to-speech/${encodeURIComponent(req.voiceId)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': this.apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: req.text,
          model_id: req.model,
          voice_settings,
        }),
      },
      'ElevenLabs speech',
    );
    if (!res.ok) throw await ttsFailure(res, 'ElevenLabs speech');
    return {
      audio: Buffer.from(await res.arrayBuffer()),
      contentType: 'audio/mpeg',
    };
  }

  /** The voices on the admin's ElevenLabs account — including any they cloned or designed. */
  async listVoices(): Promise<ElevenLabsVoice[]> {
    if (!this.apiKey)
      throw new TtsError(
        'ElevenLabs is not configured (ELEVENLABS_API_KEY)',
        'not_configured',
      );
    const res = await ttsFetch(
      `${this.base()}/voices`,
      { headers: { 'xi-api-key': this.apiKey } },
      'ElevenLabs voices',
    );
    if (!res.ok) throw await ttsFailure(res, 'ElevenLabs voices');
    const data = (await res.json()) as { voices?: any[] };
    return (data.voices ?? [])
      .filter((v) => v && typeof v.voice_id === 'string')
      .map((v) => ({
        voiceId: v.voice_id,
        name: String(v.name ?? v.voice_id),
        category: typeof v.category === 'string' ? v.category : null,
        accent: typeof v.labels?.accent === 'string' ? v.labels.accent : null,
        description:
          typeof v.description === 'string'
            ? v.description
            : typeof v.labels?.description === 'string'
              ? v.labels.description
              : null,
        previewUrl: typeof v.preview_url === 'string' ? v.preview_url : null,
      }));
  }
}
