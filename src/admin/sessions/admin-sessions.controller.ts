import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { SessionService } from 'src/session/session.service';
import { ApiBearerAuth, ApiTags, ApiQuery, ApiOperation } from '@nestjs/swagger';
import { CreateSessionDto } from 'src/dto/session/create-session.dto';
import { UpdateSessionDto } from 'src/dto/session/update-session.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Sessions')
@Controller('admin/sessions')
export class AdminSessionsController {
  constructor(private readonly sessionService: SessionService) {}

  @Post()
  @ApiOperation({
    summary: 'Create a session for STATIC mode resources',
    description:
      'Create a pre-defined session (class, appointment slot) for resources in STATIC booking mode. Sessions can be one-time (with date) or recurring (with dayOfWeek 0-6).',
  })
  create(@Body() dto: CreateSessionDto, @Req() req) {
    return this.sessionService.create(dto, req.user);
  }

  @Get()
  @ApiOperation({
    summary: 'List all sessions',
    description: 'Get all sessions for the business. Optionally filter by resourceId.',
  })
  @ApiQuery({
    name: 'resourceId',
    required: false,
    description: 'Filter sessions by resource ID',
  })
  findAll(@Query('resourceId') resourceId: string, @Req() req) {
    return this.sessionService.findAll(req.user, resourceId);
  }

  @Get('by-date-with-stats')
  @ApiOperation({
    summary: 'List sessions by date with booking stats',
    description:
      'Returns sessions that apply to a specific date with aggregate counts (booked, attended, no-show, pending, confirmed).',
  })
  @ApiQuery({
    name: 'date',
    required: true,
    description: 'Target date in YYYY-MM-DD format',
  })
  @ApiQuery({
    name: 'resourceId',
    required: false,
    description: 'Optional resource/staff filter',
  })
  @ApiQuery({
    name: 'branchId',
    required: false,
    description: 'Optional branch filter',
  })
  @ApiQuery({
    name: 'serviceId',
    required: false,
    description: 'Optional service filter',
  })
  findByDateWithStats(
    @Query('date') date: string,
    @Query('resourceId') resourceId: string,
    @Query('branchId') branchId: string,
    @Query('serviceId') serviceId: string,
    @Req() req,
  ) {
    return this.sessionService.findByDateWithStats(date, req.user, {
      resourceId,
      branchId,
      serviceId,
    });
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get session details',
    description: 'Get detailed information about a session including current bookings.',
  })
  findOne(@Param('id') id: string, @Req() req) {
    return this.sessionService.findOne(id, req.user);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a session',
    description: 'Update session details like name, time, capacity, etc.',
  })
  update(@Param('id') id: string, @Body() dto: UpdateSessionDto, @Req() req) {
    return this.sessionService.update(id, dto, req.user);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a session',
    description:
      'Delete a session. Cannot delete if there are upcoming bookings. Cancel bookings first or mark as inactive.',
  })
  remove(@Param('id') id: string, @Req() req) {
    return this.sessionService.remove(id, req.user);
  }
}
