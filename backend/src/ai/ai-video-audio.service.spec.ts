import {
  AiVideoAudioService,
  textHashOf,
  voiceKeyOf,
} from './ai-video-audio.service';

const script: any = {
  version: 1,
  title: 'T',
  finalAnswer: 'B',
  steps: ['One.', 'Two.', 'Three.'].map((narration, i) => ({
    narration,
    board: { type: 'text', text: `s${i}`, emphasis: 'normal' },
  })),
};
const preset: any = {
  id: 'p1',
  provider: 'elevenlabs',
  voiceId: 'V1',
  model: null,
  speed: 1,
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function setup(
  over: {
    voice?: any;
    canNarrate?: boolean;
    ready?: any;
    synth?: (voice: any, text: string) => Promise<any>;
  } = {},
) {
  const saved: any[] = [];
  const audio: any = {
    findOne: jest.fn(async () => over.ready ?? saved[saved.length - 1] ?? null),
    delete: jest.fn(async () => undefined),
    create: jest.fn((o: any) => o),
    save: jest.fn(async (o: any) => {
      saved.push(o);
      return o;
    }),
  };
  const voices: any = {
    resolve: jest.fn(async () =>
      over.voice === undefined ? preset : over.voice,
    ),
  };
  const tts: any = {
    canNarrate: jest.fn(() => over.canNarrate ?? true),
    synthesize: jest.fn(
      over.synth ??
        (async (_v: any, text: string) => ({
          audio: Buffer.from(text),
          contentType: 'audio/mpeg',
        })),
    ),
  };
  const uploads: any[] = [];
  const storage: any = {
    uploadBuffer: jest.fn(async (p: any) => {
      uploads.push(p);
      return { url: `https://cdn.example.com/${p.originalName}` };
    }),
  };
  return {
    svc: new AiVideoAudioService(audio, voices, tts, storage),
    audio,
    voices,
    tts,
    storage,
    uploads,
    saved,
  };
}

describe('AiVideoAudioService.withAudio', () => {
  it('leaves the lesson alone when no voice has been set up', async () => {
    const t = setup({ voice: null });
    expect(await t.svc.withAudio('L1', 'waec', script)).toBe(script);
    expect(t.tts.synthesize).not.toHaveBeenCalled();
  });

  it('leaves the lesson alone when the provider has no key or audio has nowhere public to live', async () => {
    const t = setup({ canNarrate: false });
    expect(await t.svc.withAudio('L1', 'waec', script)).toBe(script);
    expect(t.tts.synthesize).not.toHaveBeenCalled();
  });

  it("resolves the voice by the lesson's exam", async () => {
    const t = setup();
    await t.svc.withAudio('L1', 'bece', script);
    expect(t.voices.resolve).toHaveBeenCalledWith('bece');
  });

  it('generates one clip per step in the chosen voice, stores them, and returns the urls in step order', async () => {
    const t = setup();
    const out = await t.svc.withAudio('L1', 'waec', script);

    expect(t.tts.synthesize).toHaveBeenCalledTimes(3);
    expect(t.tts.synthesize).toHaveBeenCalledWith(preset, 'Two.');
    expect(
      t.uploads.every(
        (u) => u.folder === 'video-audio' && u.contentType === 'audio/mpeg',
      ),
    ).toBe(true);
    expect(out.steps.map((s: any) => s.audioUrl)).toEqual([
      'https://cdn.example.com/L1-0.mp3',
      'https://cdn.example.com/L1-1.mp3',
      'https://cdn.example.com/L1-2.mp3',
    ]);
    expect(out.steps[0].narration).toBe('One.'); // script content untouched
    expect(t.saved[0]).toEqual(
      expect.objectContaining({
        lessonId: 'L1',
        voiceKey: voiceKeyOf(preset),
        textHash: textHashOf(script),
      }),
    );
  });

  it('serves stored audio without calling the provider again', async () => {
    const ready = { textHash: textHashOf(script), urls: ['a', 'b', 'c'] };
    const t = setup({ ready });
    const out = await t.svc.withAudio('L1', 'waec', script);
    expect(out.steps.map((s: any) => s.audioUrl)).toEqual(['a', 'b', 'c']);
    expect(t.tts.synthesize).not.toHaveBeenCalled();
  });

  it('regenerates when the script text changed since the audio was made', async () => {
    const t = setup({ ready: { textHash: 'old-hash', urls: ['a', 'b', 'c'] } });
    await t.svc.withAudio('L1', 'waec', script);
    expect(t.tts.synthesize).toHaveBeenCalledTimes(3);
  });

  it('treats an edited voice (new voice id, model or speed) as a different voice', () => {
    const k = voiceKeyOf(preset);
    expect(voiceKeyOf({ ...preset, voiceId: 'V2' })).not.toBe(k);
    expect(voiceKeyOf({ ...preset, model: 'eleven_v3' })).not.toBe(k);
    expect(voiceKeyOf({ ...preset, speed: 0.9 })).not.toBe(k);
    expect(voiceKeyOf({ ...preset })).toBe(k);
  });

  it('never fails the lesson: a provider error returns the plain script, and is not retried for a minute', async () => {
    const t = setup({
      synth: async () => {
        throw new Error('quota exceeded');
      },
    });
    expect(await t.svc.withAudio('L1', 'waec', script)).toBe(script);
    expect(t.saved).toHaveLength(0);
    const calls = t.tts.synthesize.mock.calls.length;
    expect(await t.svc.withAudio('L1', 'waec', script)).toBe(script);
    expect(t.tts.synthesize.mock.calls.length).toBe(calls); // backed off
  });

  it('is all-or-nothing: if one clip fails, no half-narrated lesson is stored or returned', async () => {
    const t = setup({
      synth: async (_v: any, text: string) => {
        if (text === 'Two.') throw new Error('boom');
        return { audio: Buffer.from(text), contentType: 'audio/mpeg' };
      },
    });
    const out = await t.svc.withAudio('L1', 'waec', script);
    expect(out.steps.every((s: any) => !s.audioUrl)).toBe(true);
    expect(t.saved).toHaveLength(0);
  });

  it('shares one generation between students who open the same lesson together', async () => {
    const t = setup({
      synth: async (_v: any, text: string) => {
        await sleep(20);
        return { audio: Buffer.from(text), contentType: 'audio/mpeg' };
      },
    });
    const [a, b] = await Promise.all([
      t.svc.withAudio('L1', 'waec', script),
      t.svc.withAudio('L1', 'waec', script),
    ]);
    expect(t.tts.synthesize).toHaveBeenCalledTimes(3);
    expect(a.steps[0].audioUrl).toBe(b.steps[0].audioUrl);
  });

  it('does not make a student wait for slow audio: opens with the browser voice, and the next student gets the audio', async () => {
    const t = setup({
      synth: async (_v: any, text: string) => {
        await sleep(80);
        return { audio: Buffer.from(text), contentType: 'audio/mpeg' };
      },
    });
    (t.svc as any).audioWaitMs = 20;
    const first = await t.svc.withAudio('L1', 'waec', script);
    expect(first.steps.every((s: any) => !s.audioUrl)).toBe(true);

    await sleep(250); // generation finished in the background
    const second = await t.svc.withAudio('L1', 'waec', script);
    expect(second.steps.every((s: any) => !!s.audioUrl)).toBe(true);
    expect(t.tts.synthesize).toHaveBeenCalledTimes(3); // still only one generation
  });
});
