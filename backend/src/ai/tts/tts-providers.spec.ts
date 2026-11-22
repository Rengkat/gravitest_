import { ElevenLabsTtsProvider } from './elevenlabs-tts.provider';
import { OpenAiTtsProvider } from './openai-tts.provider';
import { TtsError } from './tts.types';

const bytes = new Uint8Array([1, 2, 3]).buffer;
const ok = (body: unknown = {}) => ({
  ok: true,
  status: 200,
  arrayBuffer: async () => bytes,
  json: async () => body,
  text: async () => '',
});
const fail = (status: number, text: string) => ({
  ok: false,
  status,
  arrayBuffer: async () => bytes,
  json: async () => ({}),
  text: async () => text,
});

describe('TTS providers', () => {
  const realFetch = (global as any).fetch;
  let fetchMock: any;
  beforeEach(() => {
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
  });
  afterEach(() => {
    (global as any).fetch = realFetch;
  });

  describe('OpenAiTtsProvider', () => {
    const provider = new OpenAiTtsProvider(
      'https://api.openai.com/v1/',
      'sk-secret',
    );
    const call = () => ({
      url: fetchMock.mock.calls[0][0],
      init: fetchMock.mock.calls[0][1],
      body: JSON.parse(fetchMock.mock.calls[0][1].body),
    });

    it('posts to /audio/speech with the key, voice and text, and returns mp3 bytes', async () => {
      fetchMock.mockResolvedValue(ok());
      const out = await provider.synthesize({
        text: 'Hello there.',
        voiceId: 'nova',
        model: 'tts-1',
        speed: 1,
      });
      const { url, init, body } = call();
      expect(url).toBe('https://api.openai.com/v1/audio/speech');
      expect(init.headers.Authorization).toBe('Bearer sk-secret');
      expect(body).toEqual({
        model: 'tts-1',
        voice: 'nova',
        input: 'Hello there.',
        response_format: 'mp3',
      });
      expect(out.contentType).toBe('audio/mpeg');
      expect(out.audio.length).toBe(3);
    });

    it('sends a numeric speed to tts-1 only when it is not the natural pace', async () => {
      fetchMock.mockResolvedValue(ok());
      await provider.synthesize({
        text: 'x',
        voiceId: 'nova',
        model: 'tts-1',
        speed: 1.2,
      });
      expect(call().body.speed).toBe(1.2);
    });

    it('steers gpt-4o-mini-tts with teaching-style instructions instead of a speed number', async () => {
      fetchMock.mockResolvedValue(ok());
      await provider.synthesize({
        text: 'x',
        voiceId: 'coral',
        model: 'gpt-4o-mini-tts',
        speed: 0.8,
      });
      const { body } = call();
      expect(body.speed).toBeUndefined();
      expect(body.instructions).toContain('teacher');
      expect(body.instructions).toContain('slower');
    });

    it('reports a provider failure with its status, never leaking the API key', async () => {
      fetchMock.mockResolvedValue(fail(401, 'Incorrect API key provided'));
      const err: TtsError = await provider
        .synthesize({ text: 'x', voiceId: 'nova', model: 'tts-1', speed: 1 })
        .catch((e) => e);
      expect(err).toBeInstanceOf(TtsError);
      expect(err.code).toBe('provider_error');
      expect(err.status).toBe(401);
      expect(err.message).not.toContain('sk-secret');
    });

    it('refuses without a key and never calls out', async () => {
      const none = new OpenAiTtsProvider(
        'https://api.openai.com/v1',
        undefined,
      );
      expect(none.isConfigured()).toBe(false);
      await expect(
        none.synthesize({
          text: 'x',
          voiceId: 'nova',
          model: 'tts-1',
          speed: 1,
        }),
      ).rejects.toMatchObject({ code: 'not_configured' });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('ElevenLabsTtsProvider', () => {
    const provider = new ElevenLabsTtsProvider(
      'https://api.elevenlabs.io/v1',
      'xi-secret',
    );
    const call = () => ({
      url: fetchMock.mock.calls[0][0],
      init: fetchMock.mock.calls[0][1],
      body: JSON.parse(fetchMock.mock.calls[0][1]?.body ?? 'null'),
    });

    it('posts to /text-to-speech/{voice} as mp3 with the xi-api-key header', async () => {
      fetchMock.mockResolvedValue(ok());
      await provider.synthesize({
        text: 'Hello.',
        voiceId: 'JBFqnCBsd6RMkjVDRZzb',
        model: 'eleven_flash_v2_5',
        speed: 1,
      });
      const { url, init, body } = call();
      expect(url).toBe(
        'https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb?output_format=mp3_44100_128',
      );
      expect(init.headers['xi-api-key']).toBe('xi-secret');
      expect(body.model_id).toBe('eleven_flash_v2_5');
      expect(body.text).toBe('Hello.');
      expect(body.voice_settings.speed).toBeUndefined();
    });

    it('applies a non-default speed and URL-encodes the voice id', async () => {
      fetchMock.mockResolvedValue(ok());
      await provider.synthesize({
        text: 'x',
        voiceId: 'a/b c',
        model: 'eleven_multilingual_v2',
        speed: 0.9,
      });
      const { url, body } = call();
      expect(url).toContain('/text-to-speech/a%2Fb%20c?');
      expect(body.voice_settings.speed).toBe(0.9);
    });

    it('lists the account voices, including cloned ones, tolerating missing fields', async () => {
      fetchMock.mockResolvedValue(
        ok({
          voices: [
            {
              voice_id: 'v1',
              name: 'Ada (clone)',
              category: 'cloned',
              labels: { accent: 'nigerian' },
              preview_url: 'https://x/p.mp3',
            },
            { voice_id: 'v2' },
            { name: 'no id, dropped' },
          ],
        }),
      );
      const voices = await provider.listVoices();
      expect(voices).toEqual([
        {
          voiceId: 'v1',
          name: 'Ada (clone)',
          category: 'cloned',
          accent: 'nigerian',
          description: null,
          previewUrl: 'https://x/p.mp3',
        },
        {
          voiceId: 'v2',
          name: 'v2',
          category: null,
          accent: null,
          description: null,
          previewUrl: null,
        },
      ]);
    });

    it('reports an unknown voice id as a provider error with its status', async () => {
      fetchMock.mockResolvedValue(fail(404, 'voice_not_found'));
      await expect(
        provider.synthesize({
          text: 'x',
          voiceId: 'nope',
          model: 'm',
          speed: 1,
        }),
      ).rejects.toMatchObject({ code: 'provider_error', status: 404 });
    });
  });
});
