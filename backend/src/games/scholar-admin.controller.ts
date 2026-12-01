import { Body, Controller, Delete, Get, Patch, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import { ScholarSettingsService } from './scholar-settings.service';
import { GamesService } from './games.service';
import { UpdateScholarSettingsDto } from './dto/scholar-game.dto';

// The admin's control panel for "Who Wants to Be a Scholar?": rounds,
// timer, prize ladder, milestones, lifelines, subjects, status.
// Questions and subjects themselves are NOT managed here — the game draws
// from the main question bank.
@ApiTags('Admin — Who Wants to Be a Scholar')
@ApiBearerAuth()
@Controller('admin/games/scholar')
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class ScholarAdminController {
  constructor(
    private readonly settings: ScholarSettingsService,
    private readonly games: GamesService,
  ) {}

  @Get('settings')
  @ApiOperation({ summary: 'Current Scholar game settings (defaults merged in)' })
  getSettings() {
    return this.settings.get();
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update Scholar game settings (validated as a whole)' })
  updateSettings(@Request() req: any, @Body() dto: UpdateScholarSettingsDto) {
    return this.settings.update(dto, req.user?.id);
  }

  @Delete('settings')
  @ApiOperation({ summary: 'Reset Scholar settings to defaults' })
  resetSettings(@Request() req: any) {
    return this.settings.reset(req.user?.id);
  }

  @Get('subjects')
  @ApiOperation({
    summary: 'Every subject with playable question counts by difficulty, and whether it can currently host a game',
  })
  subjectAvailability() {
    return this.games.getSubjectAvailability();
  }

  @Get('overview')
  @ApiOperation({ summary: 'Headline numbers for the admin dashboard' })
  overview() {
    return this.games.getAdminOverview();
  }
}
