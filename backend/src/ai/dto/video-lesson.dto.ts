import { IsUUID } from 'class-validator';

export class VideoLessonDto {
  @IsUUID()
  questionId: string;
}
