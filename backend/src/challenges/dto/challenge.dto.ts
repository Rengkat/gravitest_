import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { CADENCES, LIMITS, RECURRENCES, THEMES } from '../challenge.types';

export class PrizeTierDto {
  @IsInt() @Min(1) @Max(LIMITS.maxPrizeTiers) rank!: number;
  @IsString() @MinLength(1) @MaxLength(120) title!: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
  @IsOptional() @IsNumber() @Min(0) amountNaira?: number;
}

export class AutoPickDto {
  @IsOptional() @IsString() examType?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) subjects?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) difficulties?: string[];
  @IsOptional() @IsArray() @IsInt({ each: true }) years?: number[];
  @IsOptional() @IsArray() @IsString({ each: true }) topics?: string[];
  @IsInt() @Min(1) @Max(LIMITS.maxQuestions) count!: number;
}

export class CreateChallengeDto {
  @IsString() @MinLength(3) @MaxLength(120) title!: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsOptional() @IsIn(CADENCES) cadence?: string;
  @IsOptional() @IsString() @MaxLength(30) examType?: string;
  @IsOptional() @IsString() @MaxLength(60) subject?: string;
  @IsOptional() @IsIn(THEMES) theme?: string;

  @IsOptional() @IsDateString() registrationOpensAt?: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsInt() @Min(LIMITS.minDurationMin) @Max(LIMITS.maxDurationMin) durationMinutes?: number;

  @IsOptional() @IsIn(['free', 'basic', 'standard', 'premium', 'enterprise']) minTier?: string;
  @IsOptional() @IsInt() @Min(2) maxParticipants?: number;
  @IsOptional() @IsIn(['targeted', 'all']) audience?: string;

  @IsOptional() @IsNumber() @Min(0.01) @Max(100) pointsPerCorrect?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) penaltyPerWrong?: number;
  @IsOptional() @IsBoolean() shuffleQuestions?: boolean;
  @IsOptional() @IsBoolean() shuffleOptions?: boolean;
  @IsOptional() @IsIn(['live', 'after_close']) leaderboardVisibility?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(LIMITS.maxPrizeTiers) @ValidateNested({ each: true }) @Type(() => PrizeTierDto) prizes?: PrizeTierDto[];
  @IsOptional() @IsString() @MaxLength(1000) prizeNote?: string;

  @IsOptional() @IsIn(RECURRENCES) recurrence?: string;
  @IsOptional() @ValidateNested() @Type(() => AutoPickDto) autoPick?: AutoPickDto;
}

export class UpdateChallengeDto extends PartialType(CreateChallengeDto) {}

export class QuestionBankQueryDto {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsString() examType?: string;
  @IsOptional() @IsString() subject?: string;
  @IsOptional() @IsString() difficulty?: string;
  @IsOptional() @IsString() topic?: string;
  @IsOptional() @Type(() => Number) @IsInt() year?: number;
  // Flag questions already in this challenge so the picker can grey them out.
  @IsOptional() @IsUUID() challengeId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
}

export class AddQuestionsDto {
  @IsArray() @ArrayMaxSize(LIMITS.maxQuestions) @IsUUID('4', { each: true }) questionIds!: string[];
}

export class ReorderQuestionsDto {
  @IsArray() @ArrayMaxSize(LIMITS.maxQuestions) @IsUUID('4', { each: true }) challengeQuestionIds!: string[];
}

export class AutoPickRequestDto extends AutoPickDto {
  // false = just show me a preview; true = add them to the challenge.
  @IsOptional() @IsBoolean() apply?: boolean;
}

export class CancelChallengeDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class DisqualifyDto {
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}

export class PrizeStatusDto {
  @IsIn(['pending', 'paid', 'forfeited']) status!: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ParticipantsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
  @IsOptional() @IsString() search?: string;
}

// ── student side ─────────────────────────────────────────────────────────────

export class SaveAnswerDto {
  @IsUUID() questionId!: string; // a ChallengeQuestion id
  // The option's key; null clears the answer.
  @IsOptional() @IsString() @MaxLength(4) key!: string | null;
}

export class IntegrityDto {
  @IsInt() @Min(0) @Max(1000) blur!: number;
}

export class ClaimContactDto {
  @IsString() @MinLength(5) @MaxLength(120) contact!: string;
}

export class ListChallengesQueryDto {
  @IsOptional() @IsIn(['live', 'upcoming', 'completed', 'mine']) tab?: string;
}

export class LeaderboardQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
