import {
  LESSON_SCHEMA_VERSION,
  LessonScriptError,
  labelOf,
  parseLessonScript,
} from './video-lesson.schema';

const step = (
  narration: string,
  board: object = { type: 'text', text: 'Note' },
) => ({ narration, board });

const script = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    title: 'Solving 2x + 6 = 14',
    finalAnswer: 'B',
    steps: [
      step('We start with the equation.', {
        type: 'write',
        latex: '2x + 6 = 14',
      }),
      step('Subtract six from both sides.', { type: 'write', latex: '2x = 8' }),
      step('Divide both sides by two.', {
        type: 'write',
        latex: 'x = 4',
        emphasis: 'result',
      }),
    ],
    ...overrides,
  });

const reasonOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof LessonScriptError) return e.reason;
    throw e;
  }
  throw new Error('expected a LessonScriptError');
};

describe('parseLessonScript', () => {
  it('rebuilds a clean script from valid JSON, even when wrapped in a code fence or prose', () => {
    const out = parseLessonScript(
      'Here you go:\n```json\n' + script() + '\n```',
    );
    expect(out.version).toBe(LESSON_SCHEMA_VERSION);
    expect(out.title).toBe('Solving 2x + 6 = 14');
    expect(out.steps).toHaveLength(3);
    expect(out.steps[2].board).toEqual({
      type: 'write',
      latex: 'x = 4',
      emphasis: 'result',
    });
  });

  it('drops fields it does not know about, including a model-supplied audioUrl', () => {
    const raw = JSON.stringify({
      title: 'T',
      finalAnswer: 'B',
      extra: 1,
      steps: [
        {
          narration: 'One.',
          board: { type: 'text', text: 'a' },
          audioUrl: 'https://evil.example/x.mp3',
          junk: true,
        },
        step('Two.'),
        step('Three.'),
      ],
    });
    const out = parseLessonScript(raw);
    expect(Object.keys(out.steps[0]).sort()).toEqual(['board', 'narration']);
    expect((out as any).extra).toBeUndefined();
  });

  it('strips math delimiters from LaTeX and dollar signs from narration', () => {
    const raw = script({
      steps: [
        step('The cost is $5 each.', { type: 'write', latex: '$$x^2 + 1$$' }),
        step('Two.'),
        step('Three.'),
      ],
    });
    const out = parseLessonScript(raw);
    expect(out.steps[0].narration).toBe('The cost is 5 each.');
    expect((out.steps[0].board as any).latex).toBe('x^2 + 1');
  });

  it('falls back to a default title and null answer when they are missing', () => {
    const out = parseLessonScript(
      script({ title: '', finalAnswer: undefined }),
    );
    expect(out.title).toBe('Sabi video lesson');
    expect(out.finalAnswer).toBeNull();
  });

  describe('rejects, with a reason the model can act on', () => {
    it('non-JSON', () => {
      expect(reasonOf(() => parseLessonScript('sorry, I cannot'))).toContain(
        'not valid JSON',
      );
    });
    it('too few / too many steps', () => {
      expect(
        reasonOf(() =>
          parseLessonScript(script({ steps: [step('a'), step('b')] })),
        ),
      ).toContain('at least 3');
      expect(
        reasonOf(() =>
          parseLessonScript(
            script({ steps: Array.from({ length: 15 }, () => step('a')) }),
          ),
        ),
      ).toContain('at most 14');
    });
    it('narration with LaTeX / backslashes (it is spoken aloud)', () => {
      const bad = script({
        steps: [step('Compute \\frac{1}{2}.'), step('b'), step('c')],
      });
      expect(reasonOf(() => parseLessonScript(bad))).toContain('plain English');
    });
    it('a step with no narration', () => {
      const bad = script({ steps: [step('   '), step('b'), step('c')] });
      expect(reasonOf(() => parseLessonScript(bad))).toContain('no narration');
    });
    it('narration over the length limit', () => {
      const bad = script({
        steps: [step('x'.repeat(401)), step('b'), step('c')],
      });
      expect(reasonOf(() => parseLessonScript(bad))).toContain('too long');
    });
    it.each([
      '\\href{javascript:alert(1)}{x}',
      '\\url{http://x}',
      '\\includegraphics{a}',
      '\\htmlClass{a}{x}',
      '\\def\\a{b}',
      '\\newcommand{\\a}{b}',
    ])('forbidden LaTeX macro %s', (latex) => {
      const bad = script({
        steps: [step('a', { type: 'write', latex }), step('b'), step('c')],
      });
      expect(reasonOf(() => parseLessonScript(bad))).toContain('not allowed');
    });
    it('allows ordinary maths macros and the colour highlight', () => {
      const ok = script({
        steps: [
          step('a', {
            type: 'write',
            latex: '\\frac{a}{b} + \\sqrt{x} = \\textcolor{#facc15}{6}',
          }),
          step('b'),
          step('c'),
        ],
      });
      expect(parseLessonScript(ok).steps).toHaveLength(3);
    });
    it('unknown board types and missing payloads', () => {
      expect(
        reasonOf(() =>
          parseLessonScript(
            script({
              steps: [step('a', { type: 'video' }), step('b'), step('c')],
            }),
          ),
        ),
      ).toContain('must be');
      expect(
        reasonOf(() =>
          parseLessonScript(
            script({
              steps: [step('a', { type: 'write' }), step('b'), step('c')],
            }),
          ),
        ),
      ).toContain('latex');
    });
    it('a lesson that starts or ends on a cleared board', () => {
      const first = script({
        steps: [step('a', { type: 'clear' }), step('b'), step('c')],
      });
      const last = script({
        steps: [step('a'), step('b'), step('c', { type: 'clear' })],
      });
      expect(reasonOf(() => parseLessonScript(first))).toContain('first step');
      expect(reasonOf(() => parseLessonScript(last))).toContain('last step');
    });
  });

  describe('correct-answer guard (multiple choice)', () => {
    it('accepts the right option label in the usual spellings', () => {
      for (const finalAnswer of [
        'B',
        'b',
        '(B)',
        'B) 4',
        'Option B',
        'B. four',
      ]) {
        expect(
          parseLessonScript(script({ finalAnswer }), { correctLabel: 'B' })
            .finalAnswer,
        ).toBe(finalAnswer);
      }
    });
    it('accepts the option text when the label is missing', () => {
      expect(
        parseLessonScript(script({ finalAnswer: 'x = 4' }), {
          correctLabel: 'B',
          correctText: 'x = 4',
        }).steps,
      ).toHaveLength(3);
    });
    it('rejects a different option, no answer, or a lookalike word', () => {
      expect(
        reasonOf(() =>
          parseLessonScript(script({ finalAnswer: 'C' }), {
            correctLabel: 'B',
          }),
        ),
      ).toContain('"B"');
      expect(
        reasonOf(() =>
          parseLessonScript(script({ finalAnswer: undefined }), {
            correctLabel: 'B',
          }),
        ),
      ).toContain('"B"');
      expect(
        reasonOf(() =>
          parseLessonScript(script({ finalAnswer: 'Because' }), {
            correctLabel: 'B',
          }),
        ),
      ).toContain('"B"');
    });
    it('does no answer check for written questions', () => {
      expect(
        parseLessonScript(script({ finalAnswer: 'anything' })).finalAnswer,
      ).toBe('anything');
    });
  });
});

describe('labelOf', () => {
  it('reads the leading label only', () => {
    expect(labelOf('B')).toBe('B');
    expect(labelOf('(c)')).toBe('C');
    expect(labelOf('Option D: 12')).toBe('D');
    expect(labelOf('Because')).toBeNull();
    expect(labelOf('')).toBeNull();
  });
});
