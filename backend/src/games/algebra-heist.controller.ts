import { Body, Controller, Get, Post, Query, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AlgebraHeistService } from './algebra-heist.service';
import { HeistSessionDto, PlaceHeistTileDto, SelectHeistDoorDto, StartHeistDto } from './dto/algebra-heist.dto';

// Biodun's Algebra Heist. The server decides every placement, clock and score; the client only draws.
@ApiTags("Games — Biodun's Algebra Heist")
@ApiBearerAuth()
@Controller('games/algebra-heist')
export class AlgebraHeistController {
  constructor(private readonly heist: AlgebraHeistService) {}

  @Get('config')
  @ApiOperation({ summary: 'Admin-controlled rules, rooms, classes and who is playing' })
  config(@Request() req: any) {
    return this.heist.getPublicConfig(req.user.id);
  }

  @Get('me/active')
  @ApiOperation({ summary: 'My unfinished game (to resume after a refresh), or { active: false }' })
  async active(@Request() req: any) {
    return (await this.heist.getActiveSession(req.user.id)) ?? { active: false };
  }

  @Post('start')
  @ApiOperation({ summary: 'Start a new game for a class (settles any unfinished one)' })
  start(@Request() req: any, @Body() dto: StartHeistDto) {
    return this.heist.startSession(req.user.id, dto.classLevel);
  }

  @Post('select-door')
  @ApiOperation({ summary: 'Pick another unsolved door (only before touching the current one)' })
  selectDoor(@Request() req: any, @Body() dto: SelectHeistDoorDto) {
    return this.heist.selectDoor(req.user.id, dto.sessionId, dto.door);
  }

  @Post('place')
  @ApiOperation({ summary: 'Drop a tile into a step slot; the server says whether it fits' })
  place(@Request() req: any, @Body() dto: PlaceHeistTileDto) {
    return this.heist.placeTile(req.user.id, dto.sessionId, dto.slot, dto.tile);
  }

  @Post('hint')
  @ApiOperation({ summary: 'Reveal the next correct tile (costs clock time and one hint)' })
  hint(@Request() req: any, @Body() dto: HeistSessionDto) {
    return this.heist.useHint(req.user.id, dto.sessionId);
  }

  @Post('timeout')
  @ApiOperation({ summary: "The door's clock reached 0:00 (verified against the server clock)" })
  timeout(@Request() req: any, @Body() dto: HeistSessionDto) {
    return this.heist.timeout(req.user.id, dto.sessionId);
  }

  @Post('quit')
  @ApiOperation({ summary: 'Walk away from the current game' })
  quit(@Request() req: any, @Body() dto: HeistSessionDto) {
    return this.heist.quitSession(req.user.id, dto.sessionId);
  }

  @Get('me/stats')
  @ApiOperation({ summary: 'My best score, games played and won' })
  myStats(@Request() req: any) {
    return this.heist.getMyStats(req.user.id);
  }

  @Get('me/history')
  @ApiOperation({ summary: 'One summary row per game I have finished' })
  history(@Request() req: any, @Query('page') page = '1', @Query('limit') limit = '10') {
    return this.heist.getMyHistory(
      req.user.id,
      Math.max(1, parseInt(page, 10) || 1),
      Math.min(50, Math.max(1, parseInt(limit, 10) || 10)),
    );
  }

  @Get('leaderboard/monthly')
  @ApiOperation({ summary: 'Monthly leaderboard, ranked by best score this month' })
  leaderboard(@Request() req: any, @Query('page') page = '1', @Query('limit') limit = '50') {
    return this.heist.getMonthlyLeaderboard({
      page: Math.max(1, parseInt(page, 10) || 1),
      limit: Math.min(100, Math.max(1, parseInt(limit, 10) || 50)),
      currentUserId: req.user?.id,
    });
  }
}
