import { Controller, Get, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import { GamesStatsService } from './games-stats.service';

interface AuthedRequest {
  user: { id: string };
}

@ApiTags('Games — Overview')
@ApiBearerAuth()
@Controller()
export class GamesOverviewController {
  constructor(private readonly stats: GamesStatsService) {}

  @Get('games/overview/me')
  @ApiOperation({ summary: 'My results across every tracked game (student dashboard)' })
  mine(@Request() req: AuthedRequest) {
    return this.stats.getStudentOverview(req.user.id);
  }

  @Get('games/overview/summary')
  @ApiOperation({ summary: 'Real player counts per game (games hub)' })
  summary() {
    return this.stats.getPublicSummary();
  }

  @Get('admin/games/overview')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
  @ApiOperation({ summary: 'Real stats for every game (admin Games page)' })
  admin() {
    return this.stats.getAdminOverview();
  }
}
