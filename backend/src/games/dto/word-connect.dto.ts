import { PartialType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Subject } from 'src/common/enums/enums';
import { WC_LIMITS } from '../word-connect-layout';

const SUBJECT_KEYS = Object.values(Subject) as string[];
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const STATUSES = ['active', 'beta', 'maintenance', 'disabled'];

// ── Play ──────────────────────────────────────────────
export class StartWordConnectDto {
  @IsIn(SUBJECT_KEYS, { message: 'subjectKey must be one of the app subjects.' })
  subjectKey!: string;
}

export class SubmitWordDto {
  @IsUUID()
  sessionId!: string;

  @IsInt()
  @Min(0)
  @Max(WC_LIMITS.maxWords - 1)
  wordIndex!: number;

  @IsString()
  @MaxLength(WC_LIMITS.maxWordLength)
  guess!: string;
}

export class WordConnectSessionIdDto {
  @IsUUID()
  sessionId!: string;
}

// ── Admin ─────────────────────────────────────────────
export class WordConnectWordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @MaxLength(WC_LIMITS.maxWordLength)
  word!: string;

  @IsIn(['h', 'v'])
  dir!: 'h' | 'v';

  @IsInt()
  @Min(0)
  @Max(WC_LIMITS.maxGrid - 1)
  row!: number;

  @IsInt()
  @Min(0)
  @Max(WC_LIMITS.maxGrid - 1)
  col!: number;

  @IsString()
  @MaxLength(WC_LIMITS.maxClueLength)
  clue!: string;
}

export class CreateWordConnectPuzzleDto {
  @IsIn(SUBJECT_KEYS, { message: 'subjectKey must be one of the app subjects.' })
  subjectKey!: string;

  @IsIn(DIFFICULTIES)
  difficulty!: 'easy' | 'medium' | 'hard';

  @IsArray()
  @ArrayMinSize(WC_LIMITS.minWords)
  @ArrayMaxSize(WC_LIMITS.maxWords)
  @ValidateNested({ each: true })
  @Type(() => WordConnectWordDto)
  words!: WordConnectWordDto[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateWordConnectPuzzleDto extends PartialType(CreateWordConnectPuzzleDto) {}

export class WordClueDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @MaxLength(WC_LIMITS.maxWordLength)
  word!: string;

  @IsString()
  @MaxLength(WC_LIMITS.maxClueLength)
  clue!: string;
}

export class AutoLayoutDto {
  @IsArray()
  @ArrayMinSize(WC_LIMITS.minWords)
  @ArrayMaxSize(WC_LIMITS.maxWords)
  @ValidateNested({ each: true })
  @Type(() => WordClueDto)
  words!: WordClueDto[];
}

export class ListWordConnectPuzzlesQueryDto {
  @IsOptional()
  @IsIn(SUBJECT_KEYS)
  subjectKey?: string;

  @IsOptional()
  @IsIn(DIFFICULTIES)
  difficulty?: string;

  @IsOptional()
  @IsIn(['true', 'false'])
  isActive?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class UpdateWordConnectSettingsDto {
  @IsOptional()
  @IsIn(STATUSES)
  status?: 'active' | 'beta' | 'maintenance' | 'disabled';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  livesPerLevel?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  baseReward?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  perfectBonus?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  levelsPerGame?: number;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(20)
  tileCount?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(10)
  minDecoys?: number;

  @IsOptional()
  @IsBoolean()
  leaderboardEnabled?: boolean;
}
