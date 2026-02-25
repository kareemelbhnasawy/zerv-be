import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { BookingService } from 'src/booking/booking.service';
import {
  ApiBearerAuth,
  ApiTags,
  ApiQuery,
  ApiOperation,
} from '@nestjs/swagger';
import { RescheduleBookingDto } from 'src/dto/booking/reschedule-booking.dto';
import { CreateAdminBookingDto } from 'src/dto/booking/create-admin-booking.dto';
import { UpdateBookingDto } from 'src/dto/booking/update-booking.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

class UpdateBookingStatusDto {
  @ApiProperty({
    example: 'confirmed',
    description:
      'New status (supports FE values: confirmed|pending|attended|cancelled|need_confirm|no_show and DB values)',
  })
  @IsString()
  status: string;
}

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Bookings')
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(private readonly bookingService: BookingService) {}

  @Post()
  @ApiOperation({ summary: 'Create a booking as admin (can override rules)' })
  createBooking(@Body() dto: CreateAdminBookingDto) {
    return this.bookingService.createAdminBooking(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get business bookings with optional filters' })
  @ApiQuery({
    name: 'date',
    required: false,
    description: 'Single date YYYY-MM-DD',
  })
  @ApiQuery({
    name: 'fromDate',
    required: false,
    description: 'Range start YYYY-MM-DD',
  })
  @ApiQuery({
    name: 'toDate',
    required: false,
    description: 'Range end YYYY-MM-DD',
  })
  @ApiQuery({ name: 'staffId', required: false })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({
    name: 'search',
    required: false,
    description:
      'Free-text search over booking reference/id, customer name/phone/email, staff name, and service name',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number (default 1)',
  })
  @ApiQuery({
    name: 'pageSize',
    required: false,
    description: 'Items per page (default 50)',
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    description: 'Sort field (default startTime)',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    description: 'asc or desc (default asc)',
  })
  getBusinessBookings(
    @Req() req,
    @Query('date') date?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('staffId') staffId?: string,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: string,
  ) {
    return this.bookingService.getBusinessBookings(req.user, {
      date,
      fromDate,
      toDate,
      staffId,
      branchId,
      status,
      search,
      page: page ? parseInt(page, 10) : undefined,
      pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
      sortBy,
      sortOrder,
    });
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Update booking status only',
    description: 'Quick status update. For full updates use PATCH /admin/bookings/:id',
  })
  updateBookingStatus(
    @Param('id') id: string,
    @Body() dto: UpdateBookingStatusDto,
    @Req() req,
  ) {
    return this.bookingService.updateBookingStatus(id, dto.status, req.user);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get booking details',
    description: 'Get full booking details including service, resource, user, and branch info',
  })
  getBookingDetails(@Param('id') id: string, @Req() req) {
    return this.bookingService.getBookingDetails(id, req.user);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update booking details',
    description:
      'Update booking status, payment info, notes, and starred status. ' +
      'Supports: status, paymentStatus, paymentReference, paymentMethod, isStarred, businessNotes, notes',
  })
  updateBooking(
    @Param('id') id: string,
    @Body() dto: UpdateBookingDto,
    @Req() req,
  ) {
    return this.bookingService.updateBooking(id, dto, req.user);
  }

  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Reschedule a booking (admin)' })
  rescheduleBooking(
    @Param('id') id: string,
    @Body() dto: RescheduleBookingDto,
    @Req() req,
  ) {
    return this.bookingService.rescheduleBooking(id, dto, undefined, req.user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a booking (admin)' })
  deleteBooking(@Param('id') id: string, @Req() req) {
    return this.bookingService.deleteBooking(id, req.user);
  }
}
