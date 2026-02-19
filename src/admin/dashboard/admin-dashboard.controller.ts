import { Controller, Get, UseGuards, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { AdminDashboardService } from './admin-dashboard.service';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Dashboard')
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly dashboardService: AdminDashboardService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get dashboard statistics (counts, revenue)' })
  getStats(@Req() req) {
    return this.dashboardService.getStats(req.user);
  }
}
