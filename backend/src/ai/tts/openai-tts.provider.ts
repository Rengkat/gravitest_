import {
  TtsError,
  TtsProvider,
  TtsRequest,
  TtsResult,
  ttsFailure,
  ttsFetch,
} from './tts.types';

/** The voices OpenAI's speech endpoint offers, so the admin can pick one without typing it. */
export const OPENAI_VOICES = [
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'nova',
  'onyx',
  'sage',
  'shimmer',
  'verse',
] as const;

const STYLE =
  'Speak like a warm, patient Nigerian secondary-school teacher explaining a worked solution at a whiteboard. ' +
  'Clear, calm and encouraging; pause naturally between ideas; say numbers and symbols as a teacher would say them aloud.';

// `gpt-4o-mini-tts` takes spoken-style instructions instead of a numeric speed; the older tts-1 models take `speed`.
const STEERABLE = /^gpt-4o-mini-tts/i;

export class OpenAiTtsProvider implements TtsProvider {
  readonly id = 'openai' as const;
  readonly defaultModel = 'gpt-4o-mini-tts';

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string | undefined,
  ) {}

  isConfigured(): boolean {
    return !!this.apiKey;
  }

  async synthesize(req: TtsRequest): Promise<TtsResult> {
    if (!this.apiKey)
      throw new TtsError(
        'OpenAI is not configured (OPENAI_API_KEY)',
        'not_configured',
      );

    const body: Record<string, unknown> = {
      model: req.model,
      voice: req.voiceId,
      input: req.text,
      response_format: 'mp3',
    };
    if (STEERABLE.test(req.model)) {
      const pace =
        req.speed < 0.95
          ? ' Speak a little slower than normal.'
          : req.speed > 1.05
            ? ' Speak a little faster than normal.'
            : '';
      body.instructions = STYLE + pace;
    } else if (req.speed !== 1) {
      body.speed = req.speed;
    }

    const res = await ttsFetch(
      `${this.baseUrl.replace(/\/$/, '')}/audio/speech`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
      'OpenAI speech',
    );
    if (!res.ok) throw await ttsFailure(res, 'OpenAI speech');
    return {
      audio: Buffer.from(await res.arrayBuffer()),
      contentType: 'audio/mpeg',
    };
  }
}
