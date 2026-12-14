import { BadRequestException } from '@nestjs/common';
import { partScopeLines, resolvePartScope } from './part-scope.util';

const question = {
  modelAnswer:
    '(a) Slant height: l = 50 m. Total surface area = 3432 m². (b) Let the ages be x and y. x = 35. Sesay’s present age = 35 years.',
  explanations: [{ text: '(a) Use Pythagoras for l. (b) Form two equations and add them.' }],
  structure: [
    { label: '(a)', text: 'cone on a hemisphere', maxScore: 3 },
    { label: '(b)', text: 'ages', maxScore: 3 },
  ],
};

describe('resolvePartScope', () => {
  it('returns null for a whole-question request', () => {
    expect(resolvePartScope(question, undefined)).toBeNull();
    expect(resolvePartScope(question, '')).toBeNull();
  });

  it('scopes part (b) to its own mark scheme and its own stored explanation — nothing from part (a)', () => {
    const s = resolvePartScope(question, '(b)')!;
    expect(s.modelAnswer).toContain('x = 35');
    expect(s.modelAnswer).not.toContain('Slant height');
    expect(s.explanation).toContain('two equations');
    expect(s.explanation).not.toContain('Pythagoras');
    expect(s.modelAnswerIsWhole).toBe(false);
  });

  it('rejects a part that does not exist', () => {
    expect(() => resolvePartScope(question, '(z)')).toThrow(BadRequestException);
  });

  it('flags — and omits the stored explanation — when the text cannot be split by part', () => {
    const s = resolvePartScope(
      { ...question, modelAnswer: 'Pythagoras then simultaneous equations.', explanations: [{ text: 'General notes.' }] },
      '(b)',
    )!;
    expect(s.modelAnswerIsWhole).toBe(true);
    expect(s.explanation).toBeNull();
  });
});

describe('partScopeLines', () => {
  it('tells the model to cover ONLY that part and never start from the others', () => {
    const lines = partScopeLines(resolvePartScope(question, '(b)')!, 'explain').join('\n');
    expect(lines).toMatch(/ONLY sub-question \(b\)/);
    expect(lines).toMatch(/do not solve, summarise, or even start from them/);
    expect(lines).toContain('x = 35');
    expect(lines).not.toContain('Slant height');
  });
});
