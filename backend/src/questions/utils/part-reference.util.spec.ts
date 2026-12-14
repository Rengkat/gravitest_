import { leafModelAnswer, partReference } from './part-reference.util';
import { EssayPart } from '../types/essay-part.interface';

// Mirrors the real Question 7 on screen: one mark scheme, two answerable parts.
const SCHEME =
  '(a) Slant height: l² = 48² + 14² = 2500 → l = 50 m. Curved surface area of cone = πrl = 22/7 × 14 × 50 = 2200 m². ' +
  'Surface area of hemisphere = 2πr² = 1232 m². Total surface area = 3432 m² (3 s.f.). ' +
  '(b) Let Sesay’s and Museh’s present ages be x and y. (y − 5) = 2(x − 5) → 2x − y = 5 … (1). x + y = 100 … (2). ' +
  'Adding: 3x = 105 → x = 35. Sesay’s present age = 35 years.';

const structure: EssayPart[] = [
  { label: '(a)', text: 'cone on hemisphere', maxScore: 3 },
  { label: '(b)', text: 'ages', maxScore: 3 },
];

describe('partReference', () => {
  it('gives part (a) only its own working — not part (b)’s', () => {
    const r = partReference(SCHEME, structure, '(a)');
    expect(r.scope).toBe('part');
    expect(r.text).toContain('Slant height');
    expect(r.text).not.toContain('Sesay');
  });

  it('gives part (b) only its own working — not the cone', () => {
    const r = partReference(SCHEME, structure, '(b)');
    expect(r.scope).toBe('part');
    expect(r.text?.startsWith('(b)')).toBe(true);
    expect(r.text).toContain('x = 35');
    expect(r.text).not.toContain('Slant height');
  });

  it('cuts nested parts (a)(i) / (a)(ii) using their own labels', () => {
    const nested: EssayPart[] = [
      { label: '(a)', children: [{ label: '(i)', maxScore: 2 }, { label: '(ii)', maxScore: 2 }] },
      { label: '(b)', maxScore: 3 },
    ];
    const text = '(a) (i) Mass = 4 kg. (ii) Weight = 40 N. (b) Power = 5 W.';
    expect(partReference(text, nested, '(a).(ii)').text).toBe('(ii) Weight = 40 N.');
    expect(partReference(text, nested, '(a).(i)').text).toBe('(i) Mass = 4 kg.');
    expect(partReference(text, nested, '(b)').text).toBe('(b) Power = 5 W.');
  });

  it('uses a part’s own authored model answer in preference to slicing', () => {
    expect(partReference(SCHEME, structure, '(b)', '  own text ').text).toBe('own text');
  });

  it('says so — scope "question" — when the scheme does not mark its parts by label, instead of passing it off as the part’s', () => {
    const r = partReference('Use Pythagoras then add the areas. Then solve the simultaneous equations.', structure, '(b)');
    expect(r.scope).toBe('question');
    expect(r.text).toContain('Pythagoras');
  });

  it('a question with a single answerable part just uses the whole text', () => {
    const r = partReference('Whole answer.', [{ label: '(a)', maxScore: 3 }], '(a)');
    expect(r).toEqual({ text: 'Whole answer.', scope: 'part' });
  });

  it('returns null text when nothing is stored', () => {
    expect(partReference(null, structure, '(a)')).toEqual({ text: null, scope: 'part' });
  });
});

describe('leafModelAnswer', () => {
  it('finds the authored answer of a nested leaf by path', () => {
    const s: EssayPart[] = [{ label: '(a)', children: [{ label: '(i)', modelAnswer: ' x ' }, { label: '(ii)' }] }];
    expect(leafModelAnswer(s, '(a).(i)')).toBe('x');
    expect(leafModelAnswer(s, '(a).(ii)')).toBeNull();
  });
});
