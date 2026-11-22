import { AiVideoService } from './ai-video.service';
import { AIFeature } from 'src/common/enums/enums';

const QID = '11111111-1111-4111-8111-111111111111';

const goodReply = (finalAnswer = 'B') =>
  JSON.stringify({
    title: 'Solving it',
    finalAnswer,
    steps: [
      {
        narration: 'We start here.',
        board: { type: 'write', latex: '2x + 6 = 14' },
      },
      { narration: 'Subtract six.', board: { type: 'write', latex: '2x = 8' } },
      {
        narration: 'Divide by two.',
        board: { type: 'write', latex: 'x = 4', emphasis: 'result' },
      },
    ],
  });

const question = (over: Record<string, unknown> = {}) => ({
  id: QID,
  questionText: 'Solve 2x + 6 = 14',
  options: [
    { label: 'A', text: '2' },
    { label: 'B', text: '4' },
  ],
  answer: { correctLabel: 'B' },
  examType: 'waec',
  subject: 'mathematics',
  year: 2019,
  ...over,
});

function setup(
  opts: { cached?: any; redisExists?: boolean; images?: any[] } = {},
) {
  const calls: string[] = [];
  const stored: any[] = [];
  const lessons: any = {
    findOne: jest.fn(async () => {
      calls.push('lessons.findOne');
      return opts.cached ?? stored[stored.length - 1] ?? null;
    }),
    save: jest.fn(async (row: any) => {
      calls.push('lessons.save');
      if (!stored.includes(row)) stored.push(row);
      return row;
    }),
    create: jest.fn((row: any) => ({ id: 'row-1', ...row })),
    delete: jest.fn(async () => ({ affected: 1 })),
  };
  const router: any = {
    complete: jest.fn(async () => ({ text: goodReply(), modelId: 'm-1' })),
  };
  const promptService: any = {
    getActivePrompt: jest.fn(async () => 'PERSONA'),
  };
  const rateLimit: any = {
    assertFeatureAllowedForTier: jest.fn(async () => {
      calls.push('entitlement');
    }),
    assertWithinLimits: jest.fn(async () => {
      calls.push('limits');
    }),
  };
  const questions: any = {
    findOne: jest.fn(async () => {
      calls.push('question.findOne');
      return question();
    }),
  };
  const images: any = {
    collectQuestionImages: jest.fn(() => opts.images ?? []),
    loadAll: jest.fn(async () => [
      { label: 'Diagram', mimeType: 'image/png', data: 'AAAA' },
    ]),
  };
  const explain: any = {
    assertExplainAllowed: jest.fn(async () => {
      calls.push('guard');
    }),
    imageProblem: jest.fn((e: unknown) => e),
    withImages: jest.fn((text: string) => [{ type: 'text', text }]),
  };
  const audio: any = {
    withAudio: jest.fn(
      async (_id: string, _exam: unknown, script: any) => script,
    ),
  };
  const redis: any = {
    exists: jest.fn(async () => (opts.redisExists ? 1 : 0)),
    set: jest.fn(async () => 'OK'),
  };
  const svc = new AiVideoService(
    lessons,
    router,
    promptService,
    rateLimit,
    questions,
    images,
    explain,
    audio,
    redis,
  );
  return {
    svc,
    lessons,
    router,
    promptService,
    rateLimit,
    questions,
    images,
    explain,
    audio,
    redis,
    calls,
    stored,
  };
}

describe('AiVideoService.getLesson', () => {
  it('runs the answer-reveal guard, then the plan check, BEFORE touching the cache or the AI', async () => {
    const t = setup();
    await t.svc.getLesson('u1', QID);
    expect(t.calls.slice(0, 3)).toEqual([
      'guard',
      'entitlement',
      'question.findOne',
    ]);
    expect(t.calls.indexOf('entitlement')).toBeLessThan(
      t.calls.indexOf('lessons.findOne'),
    );
  });

  it('refuses without calling the model when the plan does not include video', async () => {
    const t = setup();
    t.rateLimit.assertFeatureAllowedForTier.mockRejectedValueOnce({
      status: 403,
      response: { code: 'UPGRADE_REQUIRED' },
    });
    await expect(t.svc.getLesson('u1', QID)).rejects.toMatchObject({
      status: 403,
    });
    expect(t.router.complete).not.toHaveBeenCalled();
    expect(t.lessons.findOne).not.toHaveBeenCalled();
  });

  it('refuses while an exam containing the question is open (same guard as AI Explain)', async () => {
    const t = setup();
    t.explain.assertExplainAllowed.mockRejectedValueOnce({ status: 403 });
    await expect(t.svc.getLesson('u1', QID)).rejects.toMatchObject({
      status: 403,
    });
    expect(t.rateLimit.assertFeatureAllowedForTier).not.toHaveBeenCalled();
    expect(t.router.complete).not.toHaveBeenCalled();
  });

  it('checks the "video" plan rule, and forgives a re-open the student already spent a free use on', async () => {
    const fresh = setup();
    await fresh.svc.getLesson('u1', QID);
    expect(fresh.rateLimit.assertFeatureAllowedForTier).toHaveBeenCalledWith(
      'u1',
      'video',
      { alreadyUnlocked: false },
    );
    expect(fresh.redis.set).toHaveBeenCalledTimes(1);

    const again = setup({ redisExists: true });
    await again.svc.getLesson('u1', QID);
    expect(again.rateLimit.assertFeatureAllowedForTier).toHaveBeenCalledWith(
      'u1',
      'video',
      { alreadyUnlocked: true },
    );
    expect(again.redis.set).not.toHaveBeenCalled();
  });

  it('serves a cached lesson without an AI call or token limits, and counts the hit', async () => {
    const cached = {
      script: { version: 1, title: 'C', finalAnswer: 'B', steps: [] },
      schemaVersion: 1,
      visionUsed: false,
      hitCount: 4,
    };
    const t = setup({ cached });
    const out = await t.svc.getLesson('u1', QID);
    expect(out).toEqual({ lesson: cached.script, cached: true, usedImages: 0 });
    expect(cached.hitCount).toBe(5);
    expect(t.router.complete).not.toHaveBeenCalled();
    expect(t.rateLimit.assertWithinLimits).not.toHaveBeenCalled();
  });

  it("hands every lesson (cached or new) to the narration step, with the question's exam, and returns what it returns", async () => {
    const cached = {
      id: 'L1',
      script: { version: 1, title: 'C', finalAnswer: 'B', steps: [] },
      schemaVersion: 1,
      visionUsed: false,
      hitCount: 0,
    };
    const t = setup({ cached });
    const narrated = { ...cached.script, title: 'with audio' };
    t.audio.withAudio.mockResolvedValueOnce(narrated);
    const out = await t.svc.getLesson('u1', QID);
    expect(t.audio.withAudio).toHaveBeenCalledWith('L1', 'waec', cached.script);
    expect(out.lesson).toEqual(narrated);

    const fresh = setup();
    await fresh.svc.getLesson('u1', QID);
    expect(fresh.audio.withAudio).toHaveBeenCalledWith(
      'row-1',
      'waec',
      expect.objectContaining({ title: 'Solving it' }),
    );
  });

  it('generates on a miss: persona + JSON contract, JSON mode, then stores a validated script', async () => {
    const t = setup();
    const out = await t.svc.getLesson('u1', QID);
    expect(out.cached).toBe(false);
    expect(out.lesson.steps).toHaveLength(3);
    expect(t.rateLimit.assertWithinLimits).toHaveBeenCalledWith('u1');

    const call = t.router.complete.mock.calls[0][0];
    expect(call.feature).toBe(AIFeature.SABI_VIDEO);
    expect(call.jsonMode).toBe(true);
    expect(call.systemPrompt).toContain('PERSONA');
    expect(call.systemPrompt).toContain('ONLY one valid JSON object');
    expect(call.messages[0].content).toContain('Correct answer: B');
    expect(t.promptService.getActivePrompt).toHaveBeenCalledWith(
      AIFeature.SABI_VIDEO,
      expect.objectContaining({
        examType: 'waec',
        subject: 'mathematics',
        year: 2019,
      }),
    );
    expect(t.stored[0]).toEqual(
      expect.objectContaining({
        questionId: QID,
        modelId: 'm-1',
        visionUsed: false,
      }),
    );
  });

  it('retries once with the rejection reason when the lesson reaches the wrong answer, and caches the fix', async () => {
    const t = setup();
    t.router.complete.mockResolvedValueOnce({
      text: goodReply('A'),
      modelId: 'm-1',
    });
    const out = await t.svc.getLesson('u1', QID);
    expect(t.router.complete).toHaveBeenCalledTimes(2);
    expect(t.router.complete.mock.calls[1][0].messages[0].content).toContain(
      'previous reply was rejected',
    );
    expect(out.lesson.finalAnswer).toBe('B');
    expect(t.stored).toHaveLength(1);
  });

  it('never caches or shows a lesson that fails validation twice', async () => {
    const t = setup();
    t.router.complete.mockResolvedValue({
      text: goodReply('A'),
      modelId: 'm-1',
    });
    await expect(t.svc.getLesson('u1', QID)).rejects.toMatchObject({
      status: 503,
      response: expect.objectContaining({
        code: 'ai_unavailable',
        retryable: true,
      }),
    });
    expect(t.router.complete).toHaveBeenCalledTimes(2);
    expect(t.stored).toHaveLength(0);
  });

  it('turns a provider outage into a student-safe retryable error', async () => {
    const t = setup();
    t.router.complete.mockRejectedValue(
      new Error('groq 429: secret internal detail'),
    );
    await expect(t.svc.getLesson('u1', QID)).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'ai_unavailable',
        message: expect.not.stringContaining('groq'),
      }),
    });
  });

  it('shares ONE generation between students who open the same uncached lesson at once', async () => {
    const t = setup();
    let release!: () => void;
    t.router.complete.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ text: goodReply(), modelId: 'm-1' });
        }),
    );
    const a = t.svc.getLesson('u1', QID);
    const b = t.svc.getLesson('u2', QID);
    await new Promise((r) => setTimeout(r, 20));
    release();
    const [ra, rb] = await Promise.all([a, b]);
    expect(t.router.complete).toHaveBeenCalledTimes(1);
    // Each student's own cap is still checked, but only ONE call is made (and logged), so the joiner spends nothing.
    expect(t.rateLimit.assertWithinLimits).toHaveBeenCalledTimes(2);
    expect(ra.lesson).toEqual(rb.lesson);
  });

  it('regenerates a cached lesson that was written without seeing the question diagram', async () => {
    const stale = {
      script: { version: 1, title: 'old', finalAnswer: 'B', steps: [] },
      schemaVersion: 1,
      visionUsed: false,
      hitCount: 0,
    };
    const t = setup({ cached: stale, images: [{ label: 'Diagram' }] });
    const out = await t.svc.getLesson('u1', QID);
    expect(out.cached).toBe(false);
    expect(t.images.loadAll).toHaveBeenCalledTimes(1);
    expect(t.router.complete.mock.calls[0][0].requiresVision).toBe(true);
    expect(stale.visionUsed).toBe(true); // existing row updated in place, no duplicate
  });
});

describe('AiVideoService.invalidate', () => {
  it('reports whether a cached lesson was discarded', async () => {
    const t = setup();
    expect(await t.svc.invalidate(QID)).toEqual({ deleted: true });
    t.lessons.delete.mockResolvedValueOnce({ affected: 0 });
    expect(await t.svc.invalidate(QID)).toEqual({ deleted: false });
  });
});
