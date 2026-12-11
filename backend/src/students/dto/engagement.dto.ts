import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

// Client heartbeat from the library viewers. Games are credited server-side only.
export class EngagementBeatDto {
  @ApiProperty({ enum: ['media', 'reading'] })
  @IsIn(['media', 'reading'])
  source!: 'media' | 'reading';

  @ApiProperty({ description: 'Library content id' })
  @IsUUID()
  refId!: string;

  @ApiProperty({
    minimum: 1,
    maximum: 60,
    description: 'Seconds spent since the previous beat',
  })
  @IsInt()
  @Min(1)
  @Max(60)
  seconds!: number;
}

// All fields optional: the admin can patch just the numbers they want to change.
export class UpdateStreakRulesDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() enabled?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  dayThreshold?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  examPoints?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  gamePoints?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  mediaPoints?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(7200)
  mediaMinSeconds?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  readingPoints?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(7200)
  readingMinSeconds?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  perSourceCap?: number;
}
