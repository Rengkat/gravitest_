import { PartialType } from '@nestjs/mapped-types';
import {
  IsArray,
  IsIn,
  IsObject,
  Matches,
  MaxLength,
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { KarmenZone } from '../entities/karmen-case.entity';

export class CreateKarmenCaseDto {
  @IsString()
  name!: string;

  @IsString()
  capital!: string;

  @IsEnum(KarmenZone)
  zone!: KarmenZone;

  @IsString()
  slogan!: string;

  @IsString()
  minerals!: string;

  @IsString()
  notable!: string;

  @IsString()
  clueCulture!: string;

  @IsString()
  clueFood!: string;

  @IsString()
  clueLandmark!: string;

  @IsString()
  clueLanguage!: string;

  @IsString()
  clueMineral!: string;

  @IsString()
  extraHint!: string;

  // Alternative wordings per clue field, e.g. { clueFood: ["...", "..."] }. Cleaned and bounded in the controller.
  @IsOptional()
  @IsObject()
  clueVariants?: Record<string, string[]>;

  // Which map region this case is (KarmenRegion.key).
  @IsString()
  @MaxLength(60)
  regionKey!: string;

  // Region names to offer as decoys (usually neighbouring states).
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  wrongAnswers?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateKarmenCaseDto extends PartialType(CreateKarmenCaseDto) {}

export class CreateKarmenInterrogationDto {
  @IsString()
  question!: string;

  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  options!: string[];

  @IsInt()
  @Min(0)
  @Max(3)
  correctIndex!: number;

  @IsString()
  witnessName!: string;

  @IsString()
  witnessRole!: string;

  @IsOptional()
  @IsString()
  witnessSvg?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateKarmenInterrogationDto extends PartialType(CreateKarmenInterrogationDto) {}

export class CreateKarmenArtifactDto {
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  iconSvg?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
export class UpdateKarmenArtifactDto extends PartialType(CreateKarmenArtifactDto) {}

export class CreateKarmenWitnessDto {
  @IsString()
  @MaxLength(100)
  label!: string;

  @IsOptional()
  @IsString()
  avatarSvg?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
export class UpdateKarmenWitnessDto extends PartialType(CreateKarmenWitnessDto) {}

// PATCH: every field optional. The service merges it over the stored settings
// (nested objects merge key by key) and runs the full rule set in
// karmen-rules.validateKarmenSettings before saving.
export class UpdateKarmenSettingsDto {
  @IsOptional() @IsIn(['active', 'maintenance']) status?: 'active' | 'maintenance';
  @IsOptional() @IsString() @MaxLength(80) title?: string;
  @IsOptional() @IsString() @MaxLength(60) characterName?: string;
  @IsOptional() @IsString() @MaxLength(80) badge?: string;
  @IsOptional() @IsString() @MaxLength(120) subtitle?: string;
  @IsOptional() @IsString() @MaxLength(400) tagline?: string;
  @IsOptional() @IsInt() gameLength?: number;
  @IsOptional() @IsInt() timerSeconds?: number;
  @IsOptional() @IsInt() startLeads?: number;
  @IsOptional() @IsInt() startHints?: number;
  @IsOptional() @IsInt() choicesPerQuestion?: number;
  @IsOptional() @IsObject() points?: Record<string, number>;
  @IsOptional() @IsInt() interrogationEvery?: number;
  @IsOptional() @IsInt() interrogationHintReward?: number;
  @IsOptional() @IsObject() finalChase?: Record<string, number | boolean>;
  @IsOptional() @IsObject() clueLabels?: Record<string, string>;
  @IsOptional() @IsObject() clueTemplates?: Record<string, string>;
  @IsOptional() @IsArray() achievements?: Record<string, unknown>[];
  @IsOptional() @IsInt() xpScoreDivisor?: number;
  @IsOptional() @IsInt() minXp?: number;
  @IsOptional() @IsInt() mapIntroMs?: number;
  @IsOptional() @IsInt() revealMs?: number;
  @IsOptional() @IsBoolean() leaderboardEnabled?: boolean;
  @IsOptional() @IsBoolean() soundDefaultOn?: boolean;
  @IsOptional() @IsObject() map?: Record<string, unknown>;
}
