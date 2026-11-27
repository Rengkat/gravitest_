import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UserId } from 'src/auth/decorators/current-user.decorator';
import { ChallengesService } from './challenges.service';
import { ClaimContactDto, IntegrityDto, LeaderboardQueryDto, ListChallengesQueryDto, SaveAnswerDto } from './dto/challenge.dto';

// What students see: discover, join, take, and review challenges. Everything about an attempt is decided on
// the server (timer, order, grading); the app only displays it.
// Not rate-limited per IP: a whole class in one computer lab shares an address, and 40 students saving answers
// at once must never be told "too many requests" in the middle of a timed challenge. Every route here needs a
// signed-in student, and an attempt is bounded by its own rules (one attempt, a deadline, valid options only).
@SkipThrottle()
@ApiTags('Challenges')
@UseGuards(JwtAuthGuard)
@Controller('challenges')
export class ChallengesController {
  constructor(private readonly challenges: ChallengesService) {}

  @Get()
  @ApiOperation({ summary: 'Challenges by tab: live, upcoming, completed, or the ones I joined' })
  list(@UserId() userId: string, @Query() q: ListChallengesQueryDto) {
    return this.challenges.list(userId, (q.tab as any) ?? 'live');
  }

  // Declared before :id so "hall-of-fame" is not read as an id.
  @Get('hall-of-fame')
  @ApiOperation({ summary: 'Recent podium finishers across completed challenges' })
  hallOfFame() {
    return this.challenges.hallOfFame();
  }

  @Get(':id')
  @ApiOperation({ summary: 'One challenge: rules, prizes, countdown, and whether I can join' })
  get(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.challenges.get(userId, id);
  }

  @Post(':id/join')
  @ApiOperation({ summary: 'Join a challenge (checks the window, plan and capacity)' })
  join(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.challenges.join(userId, id);
  }

  @Post(':id/start')
  @ApiOperation({ summary: 'Start (or resume) my attempt — the timer is set by the server' })
  start(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.challenges.start(userId, id);
  }

  @Put(':id/answers')
  @ApiOperation({ summary: 'Save one answer (or clear it with key: null)' })
  saveAnswer(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveAnswerDto) {
    return this.challenges.saveAnswer(userId, id, { questionId: dto.questionId, key: dto.key ?? null });
  }

  @Post(':id/integrity')
  @ApiOperation({ summary: 'Report how many times the student left the attempt screen (shown to admins as a soft signal)' })
  integrity(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IntegrityDto) {
    return this.challenges.reportFocusLoss(userId, id, dto.blur);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit my attempt (safe to call twice)' })
  submit(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.challenges.submit(userId, id);
  }

  @Get(':id/result')
  @ApiOperation({ summary: 'My score, rank and prize; the full answer review appears once the challenge has closed' })
  result(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.challenges.result(userId, id);
  }

  @Get(':id/leaderboard')
  @ApiOperation({ summary: 'The leaderboard (live while it runs, unless the admin hid it until the end)' })
  leaderboard(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Query() q: LeaderboardQueryDto) {
    return this.challenges.leaderboard(userId, id, q.limit ?? 50);
  }

  @Patch(':id/claim-contact')
  @ApiOperation({ summary: 'A prize winner leaves a phone/WhatsApp contact for the prize' })
  claim(@UserId() userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ClaimContactDto) {
    return this.challenges.setClaimContact(userId, id, dto.contact);
  }
}
