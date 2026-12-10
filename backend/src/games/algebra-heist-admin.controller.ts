import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import { AlgebraHeistAdminService } from './algebra-heist-admin.service';
import { AlgebraHeistSettingsService } from './algebra-heist-settings.service';
import {
  BulkHeistEquationsDto,
  CheckHeistEquationDto,
  CreateHeistEquationDto,
  ListHeistEquationsQueryDto,
  UpdateHeistEquationDto,
  UpdateHeistSettingsDto,
} from './dto/algebra-heist.dto';

// Admin control of Biodun's Algebra Heist: the rules (settings), the equation bank, readiness and analytics.
@ApiTags("Admin — Biodun's Algebra Heist")
@ApiBearerAuth()
@Controller('admin/games/algebra-heist')
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class AlgebraHeistAdminController {
  constructor(
    private readonly admin: AlgebraHeistAdminService,
    private readonly settings: AlgebraHeistSettingsService,
  ) {}

  @Get('settings')
  getSettings() {
    return this.settings.get();
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update settings (validated as a whole)' })
  updateSettings(@Request() req: any, @Body() dto: UpdateHeistSettingsDto) {
    return this.settings.update(dto, req.user?.id);
  }

  @Delete('settings')
  @ApiOperation({ summary: 'Reset settings to defaults' })
  resetSettings(@Request() req: any) {
    return this.settings.reset(req.user?.id);
  }

  @Get('readiness')
  @ApiOperation({ summary: 'Can a full game be dealt, and how many equations does each class/room have?' })
  readiness() {
    return this.admin.readiness();
  }

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('analytics')
  analytics(@Query('days') days = '30') {
    return this.admin.analytics(parseInt(days, 10) || 30);
  }

  @Get('equations')
  list(@Query() q: ListHeistEquationsQueryDto) {
    return this.admin.list(q);
  }

  // Declared before ':id' so "bulk" / "check" are never read as an id.
  @Post('equations/bulk')
  @ApiOperation({ summary: 'Import many equations at once (duplicates are skipped)' })
  bulk(@Body() dto: BulkHeistEquationsDto) {
    return this.admin.bulk(dto);
  }

  @Post('equations/check')
  @ApiOperation({ summary: 'Best-effort algebra check: does every step hold for the solution?' })
  check(@Body() dto: CheckHeistEquationDto) {
    return this.admin.check(dto.equation, dto.steps);
  }

  @Get('equations/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.get(id);
  }

  @Post('equations')
  create(@Body() dto: CreateHeistEquationDto) {
    return this.admin.create(dto);
  }

  @Patch('equations/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHeistEquationDto) {
    return this.admin.update(id, dto);
  }

  @Delete('equations/:id')
  @ApiOperation({ summary: 'Delete a never-served custom equation, otherwise retire it' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.remove(id);
  }
}
