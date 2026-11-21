import { AiPromptService } from './ai-prompt.service';
import { AIFeature, ExamType } from 'src/common/enums/enums';

// Real IsNull() returns a FindOperator; the in-memory repo below just needs to recognise "IS NULL".
jest.mock('typeorm', () => ({
  ...jest.requireActual('typeorm'),
  IsNull: () => ({ __isNull: true }),
}));

const ORIGINAL_EXPLAIN =
  'You are an expert Nigerian secondary school and JAMB examiner. Explain why the correct answer to a multiple-choice question is correct, and why the other options are wrong, in simple and encouraging language.';

function makeService() {
  const rows: any[] = [];
  const match = (r: any, w: any) =>
    Object.entries(w).every(([k, v]: any) => (v && v.__isNull ? r[k] == null : r[k] === v));
  const repo: any = {
    findOne: async ({ where }: any) =>
      rows.filter((r) => match(r, where)).sort((a, b) => b.version - a.version)[0] ?? null,
    find: async ({ where }: any) => rows.filter((r) => match(r, where)),
    update: async (w: any, patch: any) => {
      rows.filter((r) => match(r, w)).forEach((r) => Object.assign(r, patch));
    },
    create: (o: any) => ({ id: String(rows.length + 1), ...o }),
    save: async (o: any) => {
      if (!rows.includes(o)) rows.push(o);
      return o;
    },
  };
  return { svc: new AiPromptService(repo), rows };
}

describe('AiPromptService exam-aware prompts', () => {
  it('returns the original hardcoded prompt when there is no exam context', async () => {
    const { svc } = makeService();
    expect(await svc.getActivePrompt(AIFeature.SABI_EXPLAIN)).toBe(ORIGINAL_EXPLAIN);
  });

  it('builds a WAEC persona and layer for a WAEC question', async () => {
    const { svc } = makeService();
    const p = await svc.getActivePrompt(AIFeature.SABI_EXPLAIN, {
      examType: ExamType.WAEC,
      subject: 'physics',
      year: 2019,
    });
    expect(p).toContain('You are an expert WAEC examiner.');
    expect(p).toContain('Exam context: WAEC · Physics · 2019.');
    expect(p).not.toContain('JAMB');
  });

  it('uses a professional persona, not a secondary-school one, for ICAN', async () => {
    const { svc } = makeService();
    const p = await svc.getActivePrompt(AIFeature.SABI_TUTOR, { examType: ExamType.ICAN });
    expect(p).toContain('professional examination');
    expect(p).toContain('not a secondary school exam');
  });

  it('appends the exam layer to an admin general prompt and fills placeholders', async () => {
    const { svc } = makeService();
    await svc.create({ name: 'g', feature: AIFeature.SABI_EXPLAIN, prompt: 'GENERAL for {{exam}}', createdBy: 'a' });
    const p = await svc.getActivePrompt(AIFeature.SABI_EXPLAIN, { examType: ExamType.NECO });
    expect(p.startsWith('GENERAL for NECO')).toBe(true);
    expect(p).toContain('NECO conventions');
  });

  it('prefers an exam-specific admin prompt without stacking built-in guidance, and leaves the general prompt active', async () => {
    const { svc, rows } = makeService();
    await svc.create({ name: 'g', feature: AIFeature.SABI_EXPLAIN, prompt: 'GENERAL', createdBy: 'a' });
    await svc.create({ name: 'w', feature: AIFeature.SABI_EXPLAIN, examType: ExamType.WAEC, prompt: 'WAEC ONLY', createdBy: 'a' });

    const waec = await svc.getActivePrompt(AIFeature.SABI_EXPLAIN, { examType: ExamType.WAEC, subject: 'chemistry', year: 2022 });
    expect(waec.startsWith('WAEC ONLY')).toBe(true);
    expect(waec).toContain('Chemistry · 2022');
    expect(waec).not.toContain('Follow WAEC conventions');

    expect((await svc.getActivePrompt(AIFeature.SABI_EXPLAIN, { examType: ExamType.NECO })).startsWith('GENERAL')).toBe(true);
    expect(rows.filter((r) => r.examType === null && r.isActive)).toHaveLength(1);
  });

  it('versions and activates per (feature, examType)', async () => {
    const { svc, rows } = makeService();
    await svc.create({ name: 'g', feature: AIFeature.SABI_EXPLAIN, prompt: 'GENERAL', createdBy: 'a' });
    await svc.create({ name: 'w1', feature: AIFeature.SABI_EXPLAIN, examType: ExamType.WAEC, prompt: 'W1', createdBy: 'a' });
    await svc.create({ name: 'w2', feature: AIFeature.SABI_EXPLAIN, examType: ExamType.WAEC, prompt: 'W2', createdBy: 'a' });

    const waec = rows.filter((r) => r.examType === 'waec');
    expect(waec.map((r) => r.version).sort()).toEqual([1, 2]);
    expect(waec.filter((r) => r.isActive)).toHaveLength(1);

    await svc.activate(waec.find((r) => r.version === 1).id);
    expect((await svc.getActivePrompt(AIFeature.SABI_EXPLAIN, { examType: ExamType.WAEC })).startsWith('W1')).toBe(true);
    expect(rows.filter((r) => r.examType === null && r.isActive)).toHaveLength(1);
  });
});
