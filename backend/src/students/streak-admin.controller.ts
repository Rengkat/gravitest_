import { Body, Controller, Delete, Get, Patch, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { UserRole } from 'src/common/enums/enums';
import { StreakSettingsService } from './streak-settings.service';
import { UpdateStreakRulesDto } from './dto/engagement.dto';

@ApiTags('Admin — Streak rules')
@ApiBearerAuth()
@Controller('admin/streak-rules')
@Roles(UserRole.SUPER_ADMIN, UserRole.ADMIN)
export class StreakAdminController {
  constructor(private readonly settings: StreakSettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Patch()
  @ApiOperation({ summary: 'Update streak rules (validated as a whole)' })
  update(@Request() req: any, @Body() dto: UpdateStreakRulesDto) {
    return this.settings.update(dto, req.user?.id);
  }

  @Delete()
  @ApiOperation({ summary: 'Reset streak rules to defaults' })
  reset(@Request() req: any) {
    return this.settings.reset(req.user?.id);
  }
}
