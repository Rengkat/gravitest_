import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ExamType } from 'src/common/enums/enums';
import { TTS_PROVIDERS } from '../tts/tts.types';

export class CreateVoicePresetDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsIn(TTS_PROVIDERS)
  provider!: string;

  // OpenAI: a voice name (nova). ElevenLabs: a voice ID, including a cloned/custom voice's.
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  voiceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(1.5)
  speed?: number;

  // Omit for a voice used for every exam.
  @IsOptional()
  @IsEnum(ExamType)
  examType?: ExamType;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  makeDefault?: boolean;
}

export class UpdateVoicePresetDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) name?: string;
  @IsOptional() @IsIn(TTS_PROVIDERS) provider?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) voiceId?: string;
  @IsOptional() @IsString() @MaxLength(80) model?: string;
  @IsOptional() @IsNumber() @Min(0.5) @Max(1.5) speed?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

// Hear a voice before saving it (or re-hear a saved one): nothing is stored.
export class PreviewVoiceDto {
  @IsIn(TTS_PROVIDERS)
  provider!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  voiceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  model?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(1.5)
  speed?: number;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  text?: string;
}
