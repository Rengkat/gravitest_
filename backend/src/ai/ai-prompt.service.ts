import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AiSystemPrompt } from './entities/ai-system-prompt.entity';
import { AIFeature, ExamType } from 'src/common/enums/enums';
import {
  DEFAULT_PROFILE,
  PromptContext,
  applyPlaceholders,
  buildExamLayer,
  getExamProfile,
} from './exam-profiles';

// Hardcoded fallbacks so the system works before an admin configures anything in AiSystemPrompt.
// They are built per request from the exam context, so a WAEC question gets a WAEC examiner, an ICAN
// question gets a professional-exam tutor, and no context gives the original wording. Feature
// services still layer their own instructions (JSON schema, question text, etc.) on top.
type PersonaFields = { audience: string; examiner: string };

const DEFAULT_PROMPTS: Partial<
  Record<AIFeature, (p: PersonaFields) => string>
> = {
  [AIFeature.SABI_TUTOR]: (p) =>
    `You are Sabi, a friendly and patient AI tutor for ${p.audience}. Explain concepts clearly, check understanding, and encourage the student. Keep answers focused on the subject at hand.`,
  [AIFeature.SABI_EXPLAIN]: (p) =>
    `You are an expert ${p.examiner}. Explain why the correct answer to a multiple-choice question is correct, and why the other options are wrong, in simple and encouraging language.`,
  [AIFeature.PRACTICE_SCORING]: (p) =>
    `You are an expert ${p.examiner}. Score student answers fairly and provide constructive, encouraging feedback.`,
  // Persona and teaching style only — the strict JSON contract (steps, board ops, narration rules) is
  // appended in code by AiVideoService, so editing this in prompt management can never break parsing.
  [AIFeature.SABI_VIDEO]: (p) =>
    `You are an expert ${p.examiner} recording a short whiteboard video lesson. Speak like a warm, patient teacher who writes each step on the board while explaining it aloud. Teach the method, not just the answer, so the student can solve similar questions alone.`,
  [AIFeature.EXAM_GRADING]: (p) =>
    `You are an expert ${p.examiner} grading a formal exam submission. Be rigorous and consistent, following any mark scheme provided exactly.`,
};

const FALLBACK_PROMPT = 'You are a helpful educational assistant.';

@Injectable()
export class AiPromptService {
  constructor(
    @InjectRepository(AiSystemPrompt)
    private readonly promptRepository: Repository<AiSystemPrompt>,
  ) {}

  /**
   * Resolves the system prompt for a feature, adapted to the exam being asked about.
   *
   * Order of precedence:
   *  1. An active admin prompt written for exactly this exam body (feature + examType).
   *  2. The active general admin prompt (feature, examType = null), else the built-in default —
   *     both get the exam layer (exam/subject/year + that exam's guidance) appended.
   * With no exam context this returns what it always did.
   */
  async getActivePrompt(
    feature: AIFeature,
    ctx: PromptContext = {},
  ): Promise<string> {
    const examType = ctx.examType ? String(ctx.examType).toLowerCase() : null;

    if (examType) {
      const specific = await this.findActive(feature, examType);
      if (specific) {
        // The admin wrote this for this exam body, so don't second-guess it with built-in guidance —
        // only add the facts about this particular question.
        return [
          applyPlaceholders(specific.prompt, ctx),
          buildExamLayer(ctx, { withGuidance: false }),
        ]
          .filter(Boolean)
          .join('\n\n');
      }
    }

    const general = await this.findActive(feature, null);
    const profile = getExamProfile(ctx.examType);
    const persona: PersonaFields = {
      audience: profile?.audience ?? DEFAULT_PROFILE.audience,
      examiner: profile?.examiner ?? DEFAULT_PROFILE.examiner,
    };
    const base = general
      ? applyPlaceholders(general.prompt, ctx)
      : (DEFAULT_PROMPTS[feature]?.(persona) ?? FALLBACK_PROMPT);

    return [base, buildExamLayer(ctx, { withGuidance: true })]
      .filter(Boolean)
      .join('\n\n');
  }

  private findActive(
    feature: AIFeature,
    examType: string | null,
  ): Promise<AiSystemPrompt | null> {
    return this.promptRepository.findOne({
      where: { feature, isActive: true, examType: examType ?? IsNull() },
      order: { version: 'DESC' },
    });
  }

  /** examType omitted → every prompt for the feature (general + per-exam); given → just that exam's. */
  async listForFeature(
    feature: AIFeature,
    examType?: ExamType,
  ): Promise<AiSystemPrompt[]> {
    return this.promptRepository.find({
      where: examType ? { feature, examType } : { feature },
      order: { version: 'DESC' },
    });
  }

  async create(params: {
    name: string;
    feature: AIFeature;
    prompt: string;
    createdBy: string;
    examType?: ExamType;
    activate?: boolean;
  }): Promise<AiSystemPrompt> {
    // Versions and the "only one active" rule are per (feature, examType) so a WAEC prompt never
    // deactivates the general one, or the JAMB one.
    const scope = {
      feature: params.feature,
      examType: params.examType ?? IsNull(),
    };
    const latest = await this.promptRepository.findOne({
      where: scope,
      order: { version: 'DESC' },
    });

    if (params.activate !== false) {
      await this.promptRepository.update(scope, { isActive: false });
    }

    const row = this.promptRepository.create({
      name: params.name,
      feature: params.feature,
      examType: params.examType ?? null,
      prompt: params.prompt,
      version: (latest?.version ?? 0) + 1,
      isActive: params.activate !== false,
      createdBy: params.createdBy,
    });
    return this.promptRepository.save(row);
  }

  async activate(id: string): Promise<AiSystemPrompt> {
    const row = await this.promptRepository.findOne({ where: { id } });
    if (!row) throw new Error(`Prompt "${id}" not found.`);
    await this.promptRepository.update(
      { feature: row.feature, examType: row.examType ?? IsNull() },
      { isActive: false },
    );
    row.isActive = true;
    return this.promptRepository.save(row);
  }
}
