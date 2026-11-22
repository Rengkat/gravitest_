import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AiVoicePreset } from './entities/ai-voice-preset.entity';
import {
  SPEED_RANGE,
  TTS_PROVIDERS,
  type TtsProviderId,
} from './tts/tts.types';

export interface VoicePresetInput {
  name: string;
  provider: string;
  voiceId: string;
  model?: string | null;
  speed?: number | null;
  examType?: string | null;
  isActive?: boolean;
  makeDefault?: boolean;
}

const clamp = (n: number, [lo, hi]: [number, number]) =>
  Math.min(hi, Math.max(lo, n));

@Injectable()
export class AiVoiceService {
  constructor(
    @InjectRepository(AiVoicePreset)
    private readonly presets: Repository<AiVoicePreset>,
  ) {}

  /**
   * The voice a lesson for this exam should be narrated in: the exam's own default if the admin set one,
   * else the general default, else null (the player then uses the student's browser voice).
   */
  async resolve(examType?: string | null): Promise<AiVoicePreset | null> {
    const exam = examType ? String(examType).toLowerCase() : null;
    if (exam) {
      const specific = await this.presets.findOne({
        where: { examType: exam, isDefault: true, isActive: true },
      });
      if (specific) return specific;
    }
    return this.presets.findOne({
      where: { examType: IsNull(), isDefault: true, isActive: true },
    });
  }

  list(): Promise<AiVoicePreset[]> {
    return this.presets.find({ order: { examType: 'ASC', name: 'ASC' } });
  }

  async create(input: VoicePresetInput): Promise<AiVoicePreset> {
    const provider = this.checkProvider(input.provider);
    const examType = input.examType ? input.examType.toLowerCase() : null;
    const scope = { examType: examType ?? IsNull() };

    // The first voice in a scope becomes its default, so adding one voice "just works".
    const existing = await this.presets.count({ where: scope });
    const makeDefault =
      (input.makeDefault ?? existing === 0) && input.isActive !== false;
    if (makeDefault) await this.presets.update(scope, { isDefault: false });

    return this.presets.save(
      this.presets.create({
        name: input.name.trim(),
        provider,
        voiceId: input.voiceId.trim(),
        model: input.model?.trim() || null,
        speed: this.speedFor(provider, input.speed),
        examType,
        isDefault: makeDefault,
        isActive: input.isActive ?? true,
      }),
    );
  }

  async update(
    id: string,
    patch: Partial<Omit<VoicePresetInput, 'examType' | 'makeDefault'>>,
  ): Promise<AiVoicePreset> {
    const row = await this.get(id);
    if (patch.provider !== undefined)
      row.provider = this.checkProvider(patch.provider);
    if (patch.name !== undefined) row.name = patch.name.trim();
    if (patch.voiceId !== undefined) row.voiceId = patch.voiceId.trim();
    if (patch.model !== undefined) row.model = patch.model?.trim() || null;
    if (patch.isActive !== undefined) row.isActive = patch.isActive;
    // Speed is re-clamped whenever the provider OR the speed changes, since their ranges differ.
    if (patch.speed !== undefined || patch.provider !== undefined) {
      row.speed = this.speedFor(
        row.provider as TtsProviderId,
        patch.speed ?? row.speed,
      );
    }
    // An inactive voice can never be the default (it would silently fall back to the browser voice).
    if (!row.isActive) row.isDefault = false;
    return this.presets.save(row);
  }

  async setDefault(id: string): Promise<AiVoicePreset> {
    const row = await this.get(id);
    if (!row.isActive)
      throw new BadRequestException(
        'Activate this voice before making it the default.',
      );
    await this.presets.update(
      { examType: row.examType ?? IsNull() },
      { isDefault: false },
    );
    row.isDefault = true;
    return this.presets.save(row);
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const row = await this.get(id);
    await this.presets.delete({ id: row.id });
    return { deleted: true };
  }

  private async get(id: string): Promise<AiVoicePreset> {
    const row = await this.presets.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Voice not found.');
    return row;
  }

  private checkProvider(provider: string): TtsProviderId {
    if (!(TTS_PROVIDERS as string[]).includes(provider)) {
      throw new BadRequestException(
        `Unknown provider "${provider}". Use one of: ${TTS_PROVIDERS.join(', ')}.`,
      );
    }
    return provider as TtsProviderId;
  }

  private speedFor(provider: TtsProviderId, speed?: number | null): number {
    return (
      Math.round(clamp(Number(speed ?? 1) || 1, SPEED_RANGE[provider]) * 100) /
      100
    );
  }
}
