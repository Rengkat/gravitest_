import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AiVoiceService } from './ai-voice.service';

// Real IsNull() returns a FindOperator; the in-memory repo only needs to recognise "IS NULL".
jest.mock('typeorm', () => ({
  ...jest.requireActual('typeorm'),
  IsNull: () => ({ __isNull: true }),
}));

function makeService() {
  const rows: any[] = [];
  const match = (r: any, w: any) =>
    Object.entries(w).every(([k, v]: any) =>
      v && v.__isNull ? r[k] == null : r[k] === v,
    );
  const repo: any = {
    findOne: async ({ where }: any) =>
      rows.find((r) => match(r, where)) ?? null,
    find: async () => [...rows],
    count: async ({ where }: any) => rows.filter((r) => match(r, where)).length,
    update: async (w: any, patch: any) =>
      rows.filter((r) => match(r, w)).forEach((r) => Object.assign(r, patch)),
    create: (o: any) => ({ id: `v${rows.length + 1}`, ...o }),
    save: async (o: any) => {
      if (!rows.includes(o)) rows.push(o);
      return o;
    },
    delete: async ({ id }: any) => {
      const i = rows.findIndex((r) => r.id === id);
      if (i >= 0) rows.splice(i, 1);
    },
  };
  return { svc: new AiVoiceService(repo), rows };
}

const ada = { name: 'Ada', provider: 'elevenlabs', voiceId: 'VOICE1' };

describe('AiVoiceService', () => {
  it('makes the first voice in a scope its default, and keeps later ones as non-default', async () => {
    const { svc } = makeService();
    const a = await svc.create(ada);
    const b = await svc.create({
      name: 'Bayo',
      provider: 'openai',
      voiceId: 'onyx',
    });
    expect(a.isDefault).toBe(true);
    expect(b.isDefault).toBe(false);
  });

  it('makeDefault moves the default within the scope only', async () => {
    const { svc, rows } = makeService();
    await svc.create(ada);
    await svc.create({
      name: 'BECE voice',
      provider: 'openai',
      voiceId: 'nova',
      examType: 'bece',
    });
    const c = await svc.create({
      name: 'Chi',
      provider: 'openai',
      voiceId: 'sage',
      makeDefault: true,
    });
    expect(c.isDefault).toBe(true);
    expect(rows.find((r) => r.name === 'Ada').isDefault).toBe(false);
    expect(rows.find((r) => r.name === 'BECE voice').isDefault).toBe(true);
  });

  it('resolves the exam voice, else the general voice, else nothing', async () => {
    const { svc } = makeService();
    expect(await svc.resolve('waec')).toBeNull();
    await svc.create(ada);
    await svc.create({
      name: 'BECE voice',
      provider: 'openai',
      voiceId: 'nova',
      examType: 'bece',
    });
    expect((await svc.resolve('bece'))?.name).toBe('BECE voice');
    expect((await svc.resolve('BECE'))?.name).toBe('BECE voice');
    expect((await svc.resolve('waec'))?.name).toBe('Ada');
    expect((await svc.resolve(undefined))?.name).toBe('Ada');
  });

  it('never resolves an inactive voice, and an inactive voice cannot stay default', async () => {
    const { svc } = makeService();
    const a = await svc.create(ada);
    const off = await svc.update(a.id, { isActive: false });
    expect(off.isDefault).toBe(false);
    expect(await svc.resolve('waec')).toBeNull();
    await expect(svc.setDefault(a.id)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("keeps speed inside the provider's teaching range, re-clamping when the provider changes", async () => {
    const { svc } = makeService();
    const a = await svc.create({ ...ada, speed: 1.5 });
    expect(a.speed).toBe(1.2);
    const switched = await svc.update(a.id, { provider: 'openai', speed: 1.4 });
    expect(switched.speed).toBe(1.4);
    const back = await svc.update(a.id, { provider: 'elevenlabs' });
    expect(back.speed).toBe(1.2);
  });

  it('rejects an unknown provider, and trims blank models to null', async () => {
    const { svc } = makeService();
    await expect(
      svc.create({ ...ada, provider: 'azure' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await svc.create({ ...ada, model: '  ' })).model).toBeNull();
  });

  it('deletes a voice and reports a missing one as not found', async () => {
    const { svc } = makeService();
    const a = await svc.create(ada);
    expect(await svc.remove(a.id)).toEqual({ deleted: true });
    await expect(svc.remove(a.id)).rejects.toBeInstanceOf(NotFoundException);
  });
});
