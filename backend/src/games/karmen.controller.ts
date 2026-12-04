import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { KarmenService } from './karmen.service';
import { AnswerKarmenInterrogationDto, KarmenSessionIdDto, SubmitKarmenAnswerDto } from './dto/karmen-play.dto';

// Where is Madam Koi Koi? (the route keeps its original internal name, "karmen")
@ApiTags('Games — Where is Madam Koi Koi?')
@ApiBearerAuth()
@Controller('games/karmen')
export class KarmenController {
  constructor(private readonly karmenService: KarmenService) {}

  @Get('config')
  @ApiOperation({ summary: 'Admin-controlled theme text, rules, artifacts, and who is playing' })
  config(@Request() req: any) {
    return this.karmenService.getPublicConfig(req.user.id);
  }

  @Get('map')
  @ApiOperation({ summary: 'The map: every region boundary, zone names and viewBox' })
  map() {
    return this.karmenService.getMap();
  }

  @Post('start')
  @ApiOperation({ summary: 'Start a new game (settles any unfinished one)' })
  start(@Request() req: any) {
    return this.karmenService.startSession(req.user.id);
  }

  @Get('me/active')
  @ApiOperation({ summary: 'My unfinished game (to resume after a refresh), or null' })
  async active(@Request() req: any) {
    return (await this.karmenService.getActiveSession(req.user.id)) ?? { active: false };
  }

  @Post('begin')
  @ApiOperation({ summary: 'The map intro closed: start the clue clock' })
  begin(@Request() req: any, @Body() dto: KarmenSessionIdDto) {
    return this.karmenService.beginRound(req.user.id, dto.sessionId);
  }

  @Post('answer')
  @ApiOperation({ summary: 'Submit a region for the current clue (null = time ran out)' })
  answer(@Request() req: any, @Body() dto: SubmitKarmenAnswerDto) {
    return this.karmenService.submitAnswer(req.user.id, dto.sessionId, dto.chosenKey ?? null);
  }

  @Post('skip')
  @ApiOperation({ summary: 'Skip the current state (small score penalty, no lead lost)' })
  skip(@Request() req: any, @Body() dto: KarmenSessionIdDto) {
    return this.karmenService.skipClue(req.user.id, dto.sessionId);
  }

  @Post('hint')
  @ApiOperation({ summary: 'Use a hint on the current clue' })
  hint(@Request() req: any, @Body() dto: KarmenSessionIdDto) {
    return this.karmenService.useHint(req.user.id, dto.sessionId);
  }

  @Get('interrogation')
  @ApiOperation({ summary: 'Open the pending interrogation question, if any' })
  getInterrogation(@Request() req: any, @Query('sessionId', ParseUUIDPipe) sessionId: string) {
    return this.karmenService.getInterrogation(req.user.id, sessionId);
  }

  @Post('interrogation/answer')
  @ApiOperation({ summary: 'Answer the open interrogation question' })
  answerInterrogation(@Request() req: any, @Body() dto: AnswerKarmenInterrogationDto) {
    return this.karmenService.answerInterrogation(req.user.id, dto.sessionId, dto.selectedIndex);
  }

  @Post('quit')
  @ApiOperation({ summary: 'Walk away from the current game' })
  quit(@Request() req: any, @Body() dto: KarmenSessionIdDto) {
    return this.karmenService.quitSession(req.user.id, dto.sessionId);
  }

  @Get('me/stats')
  @ApiOperation({ summary: 'My high score, games played and won' })
  myStats(@Request() req: any) {
    return this.karmenService.getMyStats(req.user.id);
  }

  @Get('me/history')
  @ApiOperation({ summary: 'One summary row per game I have finished' })
  history(@Request() req: any, @Query('page') page = '1', @Query('limit') limit = '10') {
    return this.karmenService.getMyHistory(
      req.user.id,
      Math.max(1, parseInt(page, 10) || 1),
      Math.min(50, Math.max(1, parseInt(limit, 10) || 10)),
    );
  }

  @Get('me/sessions/:id')
  @ApiOperation({ summary: 'State-by-state summary of one finished game' })
  sessionDetail(@Request() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.karmenService.getMySessionDetail(req.user.id, id);
  }

  @Get('leaderboard/monthly')
  @ApiOperation({ summary: 'Monthly leaderboard, ranked by best score this month' })
  leaderboard(@Request() req: any, @Query('page') page = '1', @Query('limit') limit = '50') {
    return this.karmenService.getMonthlyLeaderboard({
      page: Math.max(1, parseInt(page, 10) || 1),
      limit: Math.min(100, Math.max(1, parseInt(limit, 10) || 50)),
      currentUserId: req.user?.id,
    });
  }
}
