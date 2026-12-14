import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { AiVideoService } from './ai-video.service';
import { VideoLessonDto } from './dto/video-lesson.dto';

import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UserId } from 'src/auth/decorators/current-user.decorator';

@ApiTags('AI Video')
@UseGuards(JwtAuthGuard)
@Controller('ai/video')
export class AiVideoController {
  constructor(private readonly videoService: AiVideoService) {}

  @Post('lesson')
  @ApiOperation({
    summary:
      'Get the animated whiteboard lesson (script) for a question, or for one sub-question when partPath is given — cached per question/part',
  })
  @ApiResponse({
    status: 201,
    description: 'Lesson generated or served from cache',
  })
  lesson(@UserId() userId: string, @Body() dto: VideoLessonDto) {
    return this.videoService.getLesson(userId, dto.questionId, dto.partPath);
  }
}
