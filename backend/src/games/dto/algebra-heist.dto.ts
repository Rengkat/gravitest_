import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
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
import { HEIST_CLASSES, type HeistClass } from '../algebra-heist-rules';

const STATUSES = ['active', 'beta', 'maintenance', 'disabled'];

// ── player ───────────────────────────────────────────────────────────────

export class StartHeistDto {
  @IsIn(HEIST_CLASSES)
  classLevel!: HeistClass;
}

export class HeistSessionDto {
  @IsUUID()
  sessionId!: string;
}

export class SelectHeistDoorDto extends HeistSessionDto {
  @IsInt()
  @Min(0)
  @Max(20)
  door!: number;
}

export class PlaceHeistTileDto extends HeistSessionDto {
  @IsInt()
  @Min(0)
  @Max(10)
  slot!: number;

  @IsString()
  @MaxLength(60)
  tile!: string;
}

// ── admin: settings ──────────────────────────────────────────────────────

class HeistRoomDto {
  @IsString()
  @MaxLength(40)
  name!: string;

  @IsString()
  @MaxLength(8)
  emoji!: string;
}

class HeistScoringDto {
  @IsOptional() @IsInt() doorBase?: number;
  @IsOptional() @IsInt() timeBonusDivisor?: number;
  @IsOptional() @IsInt() streakBonus?: number;
  @IsOptional() @IsInt() roomClearBonus?: number;
}

export class UpdateHeistSettingsDto {
  @IsOptional() @IsIn(STATUSES) status?: string;
  @IsOptional() @IsString() @MaxLength(80) title?: string;
  @IsOptional() @IsString() @MaxLength(160) tagline?: string;
  @IsOptional() @IsInt() roomCount?: number;
  @IsOptional() @IsInt() doorsPerRoom?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => HeistRoomDto)
  rooms?: HeistRoomDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(8) @IsInt({ each: true }) roomTimes?: number[];
  @IsOptional() @IsInt() extraSecondsPerStep?: number;
  @IsOptional() @IsInt() maxWrongTiles?: number;
  @IsOptional() @IsInt() maxTimeouts?: number;
  @IsOptional() @IsInt() wrongTilePenaltySec?: number;
  @IsOptional() @IsInt() maxHints?: number;
  @IsOptional() @IsInt() hintPenaltySec?: number;
  @IsOptional() @IsInt() extraDecoys?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => HeistScoringDto)
  scoring?: HeistScoringDto;

  @IsOptional() @IsInt() xpScoreDivisor?: number;
  @IsOptional() @IsInt() minXp?: number;
  @IsOptional() @IsBoolean() leaderboardEnabled?: boolean;
  @IsOptional() @IsBoolean() soundDefaultOn?: boolean;
}

// ── admin: equations ─────────────────────────────────────────────────────

export class CreateHeistEquationDto {
  @IsIn(HEIST_CLASSES)
  classLevel!: HeistClass;

  @IsInt()
  @Min(1)
  @Max(8)
  room!: number;

  @IsString()
  @MaxLength(80)
  equation!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  steps!: string[];

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(6)
  @IsString({ each: true })
  distractors!: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateHeistEquationDto extends PartialType(CreateHeistEquationDto) {}

export class ListHeistEquationsQueryDto {
  @IsOptional() @IsIn(HEIST_CLASSES) classLevel?: HeistClass;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(8) room?: number;
  @IsOptional() @IsIn(['true', 'false']) isActive?: string;
  @IsOptional() @IsString() @MaxLength(60) search?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class BulkHeistRowDto {
  @IsIn(HEIST_CLASSES)
  classLevel!: HeistClass;

  @IsInt()
  @Min(1)
  @Max(8)
  room!: number;

  @IsString()
  equation!: string;

  @IsArray()
  @IsString({ each: true })
  steps!: string[];

  @IsArray()
  @IsString({ each: true })
  distractors!: string[];
}

export class BulkHeistEquationsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BulkHeistRowDto)
  rows!: BulkHeistRowDto[];
}

export class CheckHeistEquationDto {
  @IsString()
  @MaxLength(80)
  equation!: string;

  @IsArray()
  @IsString({ each: true })
  steps!: string[];
}
