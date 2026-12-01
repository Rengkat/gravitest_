import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Subject } from 'src/common/enums/enums';

export class StartScholarSessionDto {
  @IsEnum(Subject)
  subject!: Subject;
}

export class SubmitAnswerDto {
  @IsUUID()
  sessionId!: string;

  @IsUUID()
  questionId!: string;

  // null = the countdown reached zero (server verifies against its own clock).
  @IsOptional()
  @IsString()
  selectedLabel!: string | null;
}

export class UseLifelineDto {
  @IsUUID()
  sessionId!: string;

  @IsIn(['ll50', 'phone', 'crowd', 'skip'])
  lifeline!: 'll50' | 'phone' | 'crowd' | 'skip';
}

export class QuitSessionDto {
  @IsUUID()
  sessionId!: string;
}

class ScholarLifelineTogglesDto {
  @IsOptional() @IsBoolean() ll50?: boolean;
  @IsOptional() @IsBoolean() phone?: boolean;
  @IsOptional() @IsBoolean() crowd?: boolean;
  @IsOptional() @IsBoolean() skip?: boolean;
}

// Every field optional (PATCH). The service merges this over the stored
// settings and runs the cross-field rules (ladder length, milestones...)
// in scholar-rules.validateSettings before saving.
export class UpdateScholarSettingsDto {
  @IsOptional() @IsIn(['active', 'maintenance']) status?: 'active' | 'maintenance';
  @IsOptional() @IsInt() @Min(1) @Max(100) questionsPerGame?: number;
  @IsOptional() @IsInt() @Min(0) @Max(3600) timePerQuestionSec?: number;
  @IsOptional() @IsArray() @IsInt({ each: true }) prizeLadder?: number[];
  @IsOptional() @IsArray() @IsInt({ each: true }) milestoneIndexes?: number[];
  @IsOptional() @ValidateNested() @Type(() => ScholarLifelineTogglesDto) lifelines?: ScholarLifelineTogglesDto;
  @IsOptional() @IsBoolean() difficultyProgression?: boolean;
  @IsOptional() @IsIn(['guaranteed', 'current']) walkAwayPays?: 'guaranteed' | 'current';
  @IsOptional() @IsBoolean() leaderboardEnabled?: boolean;
  // null / omitted list = all subjects; the key must be present to clear it.
  @IsOptional() @IsArray() @IsString({ each: true }) enabledSubjects?: string[] | null;
  @IsOptional() @IsInt() @Min(1) xpPrizeDivisor?: number;
  @IsOptional() @IsInt() @Min(0) minXp?: number;
  @IsOptional() @IsBoolean() soundDefaultOn?: boolean;
}

export class HistoryQueryDto {
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(1) @Max(50) limit?: number;
}
