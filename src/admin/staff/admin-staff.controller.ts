import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { StaffService } from 'src/staff/staff.service';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { CreateStaffDto } from 'src/dto/staff/create-staff.dto';
import { UpdateStaffDto } from 'src/dto/staff/update-staff.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Staff')
@Controller('admin/staff')
export class AdminStaffController {
  constructor(private readonly staffService: StaffService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new staff member' })
  create(@Body() dto: CreateStaffDto, @Req() req) {
    return this.staffService.create(dto, req.user);
  }

  @Get()
  @ApiOperation({ summary: 'Get all staff members' })
  findAll(@Req() req) {
    return this.staffService.findAll(req.user);
  }

  @Patch()
  @ApiOperation({
    summary: 'Update a staff member',
    description:
      'Update staff details including booking mode. When changing booking mode (STATIC/DYNAMIC), ' +
      'the change will take effect after the last existing booking if there are any. ' +
      'To cancel a pending booking mode transition, send pendingBookingMode: null.',
  })
  update(@Body() dto: UpdateStaffDto, @Req() req) {
    // Check raw body for explicit pendingBookingMode: null (ValidationPipe strips null values)
    const cancelPendingTransition =
      req.body &&
      'pendingBookingMode' in req.body &&
      req.body.pendingBookingMode === null;
    return this.staffService.update(dto, req.user, { cancelPendingTransition });
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a staff member' })
  remove(@Param('id') id: string, @Req() req) {
    return this.staffService.remove(id, req.user);
  }

  @Get(':id/booking-mode-status')
  @ApiOperation({
    summary: 'Get staff booking mode status',
    description:
      'Returns current booking mode, pending mode change, and info about existing bookings that may block immediate mode change.',
  })
  getBookingModeStatus(@Param('id') id: string, @Req() req) {
    return this.staffService.getBookingModeStatus(id, req.user);
  }

  @Delete(':id/booking-mode-transition')
  @ApiOperation({
    summary: 'Cancel pending booking mode transition',
    description: 'Cancel a scheduled booking mode change that has not yet taken effect.',
  })
  cancelBookingModeTransition(@Param('id') id: string, @Req() req) {
    return this.staffService.cancelBookingModeTransition(id, req.user);
  }
}
