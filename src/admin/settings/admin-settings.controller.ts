import { Controller, Get, Patch, Body, UseGuards, Req } from '@nestjs/common';
import { AdminSettingsService } from './admin-settings.service';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Settings')
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settingsService: AdminSettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get business settings' })
  getSettings(@Req() req) {
    return this.settingsService.getSettings(req.user);
  }

  @Patch()
  @ApiOperation({ summary: 'Update business settings' })
  updateSettings(@Body() body: any, @Req() req) {
    return this.settingsService.upsertSettings(req.user, body);
  }
}
