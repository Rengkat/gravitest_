// The real StorageService pulls in `nanoid` (ESM-only), which this project's jest setup cannot load. It is
// replaced by a fake below, so only the controller's own behaviour is under test.
jest.mock('src/storage/storage.service', () => ({ StorageService: class {} }));

import { BadRequestException } from '@nestjs/common';
import { ExamsController } from './exams.controller';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

function build() {
  const exams = { submitAnswer: jest.fn().mockResolvedValue({ ok: true }) };
  const storage = {
    uploadBuffer: jest.fn().mockResolvedValue({ url: 'https://cdn.test/answer-images/2026/x.png' }),
    isOwnedUrl: jest.fn((u: string, folder: string) => u.startsWith(`https://cdn.test/${folder}/`)),
  };
  const controller = new ExamsController(exams as never, storage as never);
  return { controller, exams, storage };
}

describe('ExamsController — student answer images', () => {
  it('stores a real image in the answer-images folder, trusting the bytes not the declared type', async () => {
    const { controller, storage } = build();
    const res = await controller.uploadAnswerImage({
      originalname: 'work.png',
      mimetype: 'application/octet-stream',
      buffer: PNG,
    } as Express.Multer.File);
    expect(res).toEqual({ url: 'https://cdn.test/answer-images/2026/x.png' });
    expect(storage.uploadBuffer).toHaveBeenCalledWith(
      expect.objectContaining({ folder: 'answer-images', contentType: 'image/png' }),
    );
  });

  it('rejects a non-image file even if it claims to be an image', async () => {
    const { controller, storage } = build();
    await expect(
      controller.uploadAnswerImage({
        originalname: 'x.png',
        mimetype: 'image/png',
        buffer: Buffer.from('%PDF-1.7 not really an image at all'),
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.uploadBuffer).not.toHaveBeenCalled();
  });

  it('rejects a missing file', async () => {
    const { controller } = build();
    await expect(controller.uploadAnswerImage(undefined as never)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a submission whose image URLs came from the answer-image uploader (flat and per-part)', async () => {
    const { controller, exams } = build();
    const dto = {
      sessionQuestionId: 'q',
      essayImageUrls: ['https://cdn.test/answer-images/2026/a.png'],
      partAnswers: [{ path: '1.a', essayImageUrls: ['https://cdn.test/answer-images/2026/b.png'] }],
    };
    await controller.submitAnswer('u', 's', dto as never);
    expect(exams.submitAnswer).toHaveBeenCalledWith('u', 's', dto);
  });

  it('refuses a submission that points the grader at any other URL', async () => {
    const { controller, exams } = build();
    expect(() =>
      controller.submitAnswer('u', 's', {
        sessionQuestionId: 'q',
        partAnswers: [{ path: '1.a', essayImageUrls: ['http://169.254.169.254/latest/meta-data'] }],
      } as never),
    ).toThrow(BadRequestException);
    expect(exams.submitAnswer).not.toHaveBeenCalled();
  });
});
