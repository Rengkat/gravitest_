import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type Redis from 'ioredis';
import { Repository } from 'typeorm';

import { AiVideoLesson } from './entities/ai-video-lesson.entity';
import { AiRouterService } from './ai-router.service';
import { AiPromptService } from './ai-prompt.service';
import { AiRateLimitService } from './ai-rate-limit.service';
import { AiExplainService } from './ai-explain.service';
import { AiVideoAudioService } from './ai-video-audio.service';
import { AiImageService, type LoadedImage } from './ai-image.service';
import { PromptContext, learnerPhrase } from './exam-profiles';
import {
  LESSON_SCHEMA_VERSION,
  LessonScriptError,
  parseLessonScript,
  type LessonScript,
} from './video/video-lesson.schema';
import { QuestionsService } from 'src/questions/questions.service';
import { AIFeature } from 'src/common/enums/enums';
import { REDIS_CLIENT } from 'src/redis/redis.module';

// Same idea as AI Explain: re-opening a lesson this student already spent a free allowance on, within
// this window, must not burn a second free use.
const UNLOCK_TTL_SECONDS = 24 * 60 * 60;

// One corrected retry is worth it (models usually fix a named mistake); more just burns tokens.
const MAX_ATTEMPTS = 2;

// The technical contract. Appended in code (not stored in prompt management) so an admin editing the
// teaching style can never break the JSON the player depends on.
const OUTPUT_CONTRACT = [
  'Respond with ONLY one valid JSON object — no markdown, no code fences, no text before or after it.',
  'Shape: {"title": string, "finalAnswer": string, "steps": [{"narration": string, "board": {"type": "text" | "write" | "diagram" | "clear", "text"?: string, "latex"?: string, "items"?: DiagramItem[], "emphasis"?: "normal" | "note" | "heading" | "result"}}]}',
  'Rules:',
  '- Use 4 to 10 steps. Each step has "narration" (what you SAY, one or two short sentences) and "board" (what you WRITE).',
  '- board.type "text" puts plain words on the board (a heading, a rule, a short note). "write" puts one line of maths on the board as LaTeX in "latex" (no $ signs or delimiters). "clear" wipes the board before a new part — use it rarely, and still give narration.',
  '- board.type "diagram" DRAWS on the board, and is how you teach constructions, loci, bearings, circle theorems and any figure. Each "diagram" step ADDS its "items" to the drawing already on the board, so build the figure one move per step while you narrate that move (a "clear" step wipes it). Use it whenever the question asks to construct, draw, sketch or locate something, or refers to a figure.',
  '- Diagram board: 100 wide (x) by 70 high (y), origin bottom-left, y pointing UP. Pick a scale so the whole figure fits (for example 1 cm = 6 board units) and COMPUTE every coordinate exactly with trigonometry, so the lengths and angles on the board are true to the numbers in the question. Angles are degrees measured anticlockwise from the positive x-axis.',
  '- DiagramItem is one of: {"kind":"point","name":"A","x":10,"y":20} (a dot with its letter); {"kind":"line","x1":0,"y1":0,"x2":40,"y2":0,"dashed":false} (a straight segment; dashed for construction lines); {"kind":"arc","cx":10,"cy":20,"r":30,"from":0,"to":60} (a compass arc or circle about a centre, anticlockwise from "from" to "to"; from 0 to 360 is a full circle); {"kind":"angle","x":10,"y":20,"from":0,"to":120,"label":"120°"} (an angle mark at a vertex); {"kind":"label","x":20,"y":10,"text":"7 cm"} (plain text such as a length). Names and labels are plain text, never LaTeX. At most 14 items per step.',
  '- Narration is spoken aloud by a voice. It must be plain spoken English: never LaTeX, never backslashes, never symbols like ^ _ = ; say "x squared", "equals", "divided by", "square root of".',
  '- Board lines are short — one idea per line, the way a teacher writes on a chalkboard. In LaTeX you may highlight the key part with \\textcolor{#facc15}{...}.',
  '- Step 1 states what the question asks. Build the solution one line at a time. The last step puts the final answer on the board with "emphasis": "result".',
  '- "finalAnswer": for a multiple-choice question it MUST be exactly the correct option letter you are given (for example "B"). For a written question, a short final answer.',
  '- Never contradict the correct answer, official explanation or mark scheme you are given, and never invent facts they do not support.',
].join('\n');

export interface VideoLessonResult {
  lesson: LessonScript;
  cached: boolean;
  usedImages: number;
}

@Injectable()
export class AiVideoService {
  private readonly logger = new Logger(AiVideoService.name);

  // Two students opening the same uncached lesson at once share ONE generation, not two.
  // (Across several server instances the unique index on questionId still prevents duplicates.)
  private readonly inflight = new Map<string, Promise<AiVideoLesson>>();

  constructor(
    @InjectRepository(AiVideoLesson)
    private readonly lessons: Repository<AiVideoLesson>,

    private readonly router: AiRouterService,
    private readonly promptService: AiPromptService,
    private readonly rateLimitService: AiRateLimitService,
    private readonly questionsService: QuestionsService,
    private readonly images: AiImageService,
    // Reused for the answer-reveal guard and the image helpers, so Video can never be a back door
    // around the rules AI Explain enforces.
    private readonly explain: AiExplainService,
    // Adds the admin-chosen narration voice (when one is set up). Never blocks or fails the lesson.
    private readonly audio: AiVideoAudioService,

    @Optional() @Inject(REDIS_CLIENT) private readonly redis?: Redis,
  ) {}

  async getLesson(
    userId: string,
    questionId: string,
  ): Promise<VideoLessonResult> {
    // 0. A lesson walks to the correct answer, so it is refused whenever an explanation would be:
    //    while an exam containing the question is open, and (in practice) until it was attempted.
    await this.explain.assertExplainAllowed(userId, questionId);

    // 1. ACCESS FIRST, before the cache, so a cached lesson is never a free pass around the plan rules.
    const unlockKey = `ai:video:unlock:${userId}:${questionId}`;
    const alreadyUnlocked = await this.wasUnlocked(unlockKey);
    await this.rateLimitService.assertFeatureAllowedForTier(userId, 'video', {
      alreadyUnlocked,
    });
    if (!alreadyUnlocked) await this.markUnlocked(unlockKey);

    const question = await this.questionsService.findOne(questionId);
    if (!question) throw new NotFoundException('Question not found.');

    let imageRefs;
    try {
      imageRefs = this.images.collectQuestionImages(question);
    } catch (err) {
      throw this.explain.imageProblem(err, questionId);
    }
    const needsVision = imageRefs.length > 0;

    // 2. Shared cache. A lesson for a question with images is only reusable if it was written WITH them.
    const cached = await this.lessons.findOne({ where: { questionId } });
    if (
      cached &&
      cached.schemaVersion === LESSON_SCHEMA_VERSION &&
      (!needsVision || cached.visionUsed)
    ) {
      cached.hitCount += 1;
      await this.lessons.save(cached);
      const lesson = await this.audio.withAudio(
        cached.id,
        question.examType,
        cached.script,
      );
      return {
        lesson,
        cached: true,
        usedImages: needsVision ? imageRefs.length : 0,
      };
    }

    // 3. Miss = a real AI call: enforce this student's per-tier request/token caps (a check, not a
    //    spend, so it is safe for every caller — nobody over their cap rides along on someone else's call).
    await this.rateLimitService.assertWithinLimits(userId);

    //    Then join the generation already running for this question, or start it. There must be NO await
    //    between the lookup and the set, or two students arriving together would both start one.
    let pending = this.inflight.get(questionId);
    if (!pending) {
      pending = this.generateAndStore(
        userId,
        question,
        imageRefs,
        needsVision,
      ).finally(() => {
        this.inflight.delete(questionId);
      });
      this.inflight.set(questionId, pending);
    }
    const row = await pending;
    const lesson = await this.audio.withAudio(
      row.id,
      question.examType,
      row.script,
    );
    return {
      lesson,
      cached: false,
      usedImages: row.visionUsed ? imageRefs.length : 0,
    };
  }

  /** Admin: drop a bad lesson so the next student's request regenerates it. */
  async invalidate(questionId: string): Promise<{ deleted: boolean }> {
    const res = await this.lessons.delete({ questionId });
    return { deleted: (res.affected ?? 0) > 0 };
  }

  private async generateAndStore(
    userId: string,
    question: any,
    imageRefs: ReturnType<AiImageService['collectQuestionImages']>,
    needsVision: boolean,
  ): Promise<AiVideoLesson> {
    const questionId: string = question.id;

    // Real image bytes, or a reported failure — never a lesson about a diagram the model did not see.
    let loaded: LoadedImage[] = [];
    if (needsVision) {
      try {
        loaded = await this.images.loadAll(imageRefs);
      } catch (err) {
        throw this.explain.imageProblem(err, questionId);
      }
    }

    const promptCtx: PromptContext = {
      examType: question.examType,
      subject: question.subject,
      year: question.year,
      candidateType: question.candidateType,
    };
    const persona = await this.promptService.getActivePrompt(
      AIFeature.SABI_VIDEO,
      promptCtx,
    );
    const systemPrompt = `${persona}\n\n${OUTPUT_CONTRACT}`;
    const userText = this.buildUserContent(question, loaded);

    const correctLabel: string | null = question.answer?.correctLabel ?? null;
    const correctText: string | null =
      (question.options ?? []).find((o: any) => o.label === correctLabel)
        ?.text ?? null;

    let script: LessonScript | null = null;
    let modelId: string | null = null;
    let rejection: string | null = null;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !script; attempt++) {
      const text = rejection
        ? `${userText}\n\nYour previous reply was rejected: ${rejection}\nReturn the corrected JSON object only.`
        : userText;

      let result;
      try {
        result = await this.router.complete({
          feature: AIFeature.SABI_VIDEO,
          userId,
          systemPrompt,
          messages: [
            {
              role: 'user',
              content: needsVision
                ? this.explain.withImages(text, loaded)
                : text,
            },
          ],
          jsonMode: true,
          requiresVision: needsVision,
          relatedEntityType: 'video_lesson',
          relatedEntityId: questionId,
        });
      } catch (err) {
        if (err instanceof HttpException) throw err;
        this.logger.error(
          `Video lesson call failed for ${questionId}: ${(err as Error).message}`,
        );
        throw this.unavailable();
      }

      try {
        script = parseLessonScript(result.text, { correctLabel, correctText });
        modelId = result.modelId ?? null;
      } catch (err) {
        if (!(err instanceof LessonScriptError)) throw err;
        rejection = err.reason;
        this.logger.warn(
          `Video lesson for ${questionId} rejected (attempt ${attempt}/${MAX_ATTEMPTS}): ${err.reason}`,
        );
      }
    }

    // Never cache — and never show — a script that failed validation.
    if (!script) throw this.unavailable();

    return this.store(questionId, script, modelId, needsVision);
  }

  private async store(
    questionId: string,
    script: LessonScript,
    modelId: string | null,
    visionUsed: boolean,
  ): Promise<AiVideoLesson> {
    const existing = await this.lessons.findOne({ where: { questionId } });
    if (existing) {
      Object.assign(existing, {
        script,
        modelId,
        visionUsed,
        schemaVersion: LESSON_SCHEMA_VERSION,
      });
      return this.lessons.save(existing);
    }
    try {
      return await this.lessons.save(
        this.lessons.create({
          questionId,
          script,
          modelId,
          visionUsed,
          schemaVersion: LESSON_SCHEMA_VERSION,
          hitCount: 0,
        }),
      );
    } catch (err) {
      // Another server instance stored one a moment ago: use theirs.
      if ((err as { code?: string }).code === '23505') {
        const winner = await this.lessons.findOne({ where: { questionId } });
        if (winner) return winner;
      }
      throw err;
    }
  }

  private unavailable(): HttpException {
    return new HttpException(
      {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'ai_unavailable',
        retryable: true,
        message:
          "Sabi couldn't put this lesson together just now. Please try again in a moment.",
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  private buildUserContent(question: any, images: LoadedImage[]): string {
    const options = (question.options ?? [])
      .map((o: any) => `${o.label}) ${o.text}`)
      .join('\n');
    const correctLabel = question.answer?.correctLabel;
    const existingExplanation = question.explanations?.[0]?.text;
    const passage = question.passage;

    return [
      passage?.passageText
        ? `Passage the question refers to:\n${passage.instructions ? `${passage.instructions}\n` : ''}${passage.passageText}`
        : '',
      `Question: ${question.questionText}`,
      images.length
        ? `The question comes with ${images.length} image${images.length === 1 ? '' : 's'}, attached after this message in this order:\n` +
          images.map((img, i) => `  Image ${i + 1}: ${img.label}`).join('\n') +
          '\nLook at every image carefully BEFORE teaching. Use the labels, values and markings you actually see, and refer to parts of the diagram by the labels printed on it. If something is unclear, say so — never invent details.'
        : '',
      options ? `Options:\n${options}` : '',
      correctLabel ? `Correct answer: ${correctLabel}` : '',
      question.modelAnswer
        ? `Model answer / mark scheme:\n${question.modelAnswer}`
        : '',
      existingExplanation
        ? `Official explanation on file: ${existingExplanation}`
        : '',
      correctLabel
        ? `Teach this as a whiteboard lesson that works up to option "${correctLabel}", then briefly shows why each other option is wrong.`
        : 'This is a written (theory/practical) question. Teach it as a whiteboard lesson: the method step by step, the key points a strong answer must contain, and the most common mistake. If it asks for a construction, drawing or figure, actually DRAW it with "diagram" steps, one construction move at a time (draw the base line, set the compass and draw the arc, mark the intersection, and so on), then state the result.',
      `Keep it encouraging and easy to follow for ${learnerPhrase({ examType: question.examType })}.`,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private async wasUnlocked(key: string): Promise<boolean> {
    if (!this.redis) return false;
    try {
      return (await this.redis.exists(key)) === 1;
    } catch {
      return false; // fail-safe: worst case a re-open counts again, never a free pass
    }
  }

  private async markUnlocked(key: string): Promise<void> {
    if (!this.redis) return;
    try {
      await this.redis.set(key, '1', 'EX', UNLOCK_TTL_SECONDS);
    } catch {
      /* best effort */
    }
  }
}
