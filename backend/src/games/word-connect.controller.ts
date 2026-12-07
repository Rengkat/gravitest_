import { Body, Controller, Get, Post, Query, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WordConnectService } from './word-connect.service';
import {
  StartWordConnectDto,
  SubmitWordDto,
  WordConnectSessionIdDto,
} from './dto/word-connect.dto';

interface AuthedRequest {
  user: { id: string };
}

@ApiTags('Games — Word Connect')
@ApiBearerAuth()
@Controller('games/word-connect')
export class WordConnectController {
  constructor(private readonly service: WordConnectService) {}

  @Get('config')
  @ApiOperation({ summary: 'Live rules (hearts, rewards, levels per game) and game status' })
  config() {
    return this.service.getConfig();
  }

  @Get('subjects')
  @ApiOperation({ summary: 'Subjects with puzzles, plus this player\u2019s progress in each' })
  getSubjects(@Request() req: AuthedRequest) {
    return this.service.getSubjects(req.user.id);
  }

  @Post('start')
  @ApiOperation({ summary: 'Start a new Word Connect session for a subject' })
  start(@Request() req: AuthedRequest, @Body() dto: StartWordConnectDto) {
    return this.service.startSession(req.user.id, dto.subjectKey);
  }

  @Post('word')
  @ApiOperation({ summary: 'Submit a guess for one word in the current puzzle' })
  submit(@Request() req: AuthedRequest, @Body() dto: SubmitWordDto) {
    return this.service.submitWord(req.user.id, dto.sessionId, dto.wordIndex, dto.guess);
  }

  @Post('quit')
  @ApiOperation({ summary: 'Leave the game, keeping what was earned' })
  quit(@Request() req: AuthedRequest, @Body() dto: WordConnectSessionIdDto) {
    return this.service.quitSession(req.user.id, dto.sessionId);
  }

  @Get('me/stats')
  @ApiOperation({ summary: 'My Word Connect stats' })
  myStats(@Request() req: AuthedRequest) {
    return this.service.getMyStats(req.user.id);
  }

  @Get('leaderboard/monthly')
  @ApiOperation({
    summary: 'Monthly leaderboard — ranked by best single game this month',
    description:
      'Free to play for everyone; only students with an active paid subscription are flagged ' +
      'eligible to win the monthly incentive.',
  })
  leaderboard(
    @Request() req: AuthedRequest,
    @Query('page') page = '1',
    @Query('limit') limit = '50',
  ) {
    return this.service.getMonthlyLeaderboard({
      page: Math.max(1, parseInt(page, 10) || 1),
      limit: Math.min(100, Math.max(1, parseInt(limit, 10) || 50)),
      currentUserId: req.user?.id,
    });
  }
}
