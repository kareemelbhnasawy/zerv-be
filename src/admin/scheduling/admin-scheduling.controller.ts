import {
  Controller,
  Post,
  Get,
  Delete,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { SchedulingService } from 'src/scheduling/scheduling.service';
import {
  ApiBearerAuth,
  ApiTags,
  ApiQuery,
  ApiOperation,
} from '@nestjs/swagger';
import { CreateScheduleDto } from 'src/dto/schedule/create-schedule.dto';
import { CreateBreakDto } from 'src/dto/schedule/create-break.dto';
import { CreateScheduleExceptionDto } from 'src/dto/schedule/create-exception.dto';
import { UpdateScheduleDto } from 'src/dto/schedule/update-schedule.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Scheduling')
@Controller('admin/scheduling')
export class AdminSchedulingController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Post('schedules')
  createSchedule(@Body() dto: CreateScheduleDto, @Req() req) {
    return this.schedulingService.createSchedule(dto, req.user);
  }

  @Get('schedules')
  @ApiQuery({ name: 'resourceId', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  getSchedules(
    @Query('resourceId') resourceId?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.schedulingService.getSchedules(resourceId, branchId);
  }

  @Patch('schedules/:id')
  @ApiOperation({ summary: 'Update a schedule entry' })
  updateSchedule(
    @Param('id') id: string,
    @Body() dto: UpdateScheduleDto,
    @Req() req,
  ) {
    return this.schedulingService.updateSchedule(id, dto, req.user);
  }

  @Delete('schedules/:id')
  deleteSchedule(@Param('id') id: string, @Req() req) {
    return this.schedulingService.deleteSchedule(id, req.user);
  }

  @Post('breaks')
  createBreak(@Body() dto: CreateBreakDto, @Req() req) {
    return this.schedulingService.createBreak(dto, req.user);
  }

  @Get('breaks')
  @ApiQuery({ name: 'resourceId', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  getBreaks(
    @Query('resourceId') resourceId?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.schedulingService.getBreaks(resourceId, branchId);
  }

  @Delete('breaks/:id')
  deleteBreak(@Param('id') id: string, @Req() req) {
    return this.schedulingService.deleteBreak(id, req.user);
  }

  @Post('exceptions')
  createException(@Body() dto: CreateScheduleExceptionDto, @Req() req) {
    return this.schedulingService.createException(dto, req.user);
  }

  @Get('exceptions')
  @ApiQuery({ name: 'resourceId', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({
    name: 'includeBusinessWide',
    required: false,
    description: 'Set to false to exclude business-wide holiday exceptions',
  })
  getExceptions(
    @Req() req,
    @Query('resourceId') resourceId?: string,
    @Query('branchId') branchId?: string,
    @Query('includeBusinessWide') includeBusinessWide?: string,
  ) {
    return this.schedulingService.getExceptions(resourceId, branchId, req.user, {
      includeBusinessWide: includeBusinessWide !== 'false',
    });
  }

  @Delete('exceptions/:id')
  deleteException(@Param('id') id: string, @Req() req) {
    return this.schedulingService.deleteException(id, req.user);
  }
}
