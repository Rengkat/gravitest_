import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class VideoLessonDto {
  @IsUUID()
  questionId: string;

  // Theory/practical only: the dot-path of ONE sub-question. The lesson then teaches that part alone.
  @IsOptional()
  @IsString()
  @MaxLength(200)
  partPath?: string;
}
