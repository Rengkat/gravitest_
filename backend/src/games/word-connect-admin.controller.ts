import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import {
  AutoLayoutDto,
  CreateWordConnectPuzzleDto,
  ListWordConnectPuzzlesQueryDto,
  UpdateWordConnectPuzzleDto,
  UpdateWordConnectSettingsDto,
} from './dto/word-connect.dto';
import { WordConnectAdminService } from './word-connect-admin.service';

interface AuthedRequest {
  user: { id: string };
}

@ApiTags('Admin — Word Connect')
@ApiBearerAuth()
@Controller('admin/games/word-connect')
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class WordConnectAdminController {
  constructor(private readonly service: WordConnectAdminService) {}

  @Get('puzzles')
  @ApiOperation({ summary: 'Paginated puzzle list (filter by subject, difficulty, status, search)' })
  list(@Query() q: ListWordConnectPuzzlesQueryDto) {
    return this.service.listPuzzles(q);
  }

  @Post('puzzles/auto-layout')
  @ApiOperation({ summary: 'Arrange a list of words + clues into an interlocking grid' })
  autoLayout(@Body() dto: AutoLayoutDto) {
    return this.service.autoLayout(dto);
  }

  @Get('puzzles/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPuzzle(id);
  }

  @Post('puzzles')
  @ApiOperation({ summary: 'Create a puzzle (grid is validated: letters must match at crossings)' })
  create(@Body() dto: CreateWordConnectPuzzleDto) {
    return this.service.createPuzzle(dto);
  }

  @Patch('puzzles/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateWordConnectPuzzleDto) {
    return this.service.updatePuzzle(id, dto);
  }

  @Delete('puzzles/:id')
  @ApiOperation({ summary: 'Delete a never-played custom puzzle, otherwise retire it' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.removePuzzle(id);
  }

  @Get('subjects')
  @ApiOperation({ summary: 'Content coverage per subject + the full list of app subjects' })
  subjects() {
    return this.service.getSubjectCoverage();
  }

  @Get('analytics')
  analytics(@Query('days') days = '30') {
    return this.service.getAnalytics(parseInt(days, 10) || 30);
  }

  @Get('settings')
  getSettings() {
    return this.service.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update live game rules (hearts, rewards, levels, status)' })
  updateSettings(@Request() req: AuthedRequest, @Body() dto: UpdateWordConnectSettingsDto) {
    return this.service.updateSettings(dto, req.user?.id ?? null);
  }
}
