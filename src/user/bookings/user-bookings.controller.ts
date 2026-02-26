import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { BookingService } from 'src/booking/booking.service';
import {
  ApiBearerAuth,
  ApiTags,
  ApiQuery,
  ApiOperation,
} from '@nestjs/swagger';
import { CreateBookingDto } from 'src/dto/booking/create-booking.dto';
import { CreateGuestBookingDto } from 'src/dto/booking/create-guest-booking.dto';
import { RescheduleBookingDto } from 'src/dto/booking/reschedule-booking.dto';
import { GetAvailabilityDto } from 'src/dto/booking/get-availability.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { OptionalJwtAuthGuard } from 'src/auth/helper/optional-jwt-auth.guard';

@ApiTags('Bookings')
@Controller('bookings')
export class UserBookingsController {
  constructor(private readonly bookingService: BookingService) {}

  @Get('availability')
  getAvailability(@Query() dto: GetAvailabilityDto) {
    return this.bookingService.getAvailability(dto);
  }

  @Post('guest')
  @ApiOperation({ summary: 'Create a booking as a guest (no auth required)' })
  createGuestBooking(@Body() dto: CreateGuestBookingDto) {
    return this.bookingService.createGuestBooking(dto);
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post()
  createBooking(@Body() dto: CreateBookingDto, @Req() req: any) {
    if (req.user?.role === 'USER') {
      return this.bookingService.createBooking(dto, req.user.id);
    }

    if (!dto.customerName || !dto.customerEmail) {
      throw new BadRequestException(
        'customerName and customerEmail are required for guest booking',
      );
    }

    return this.bookingService.createGuestBooking({
      serviceId: dto.serviceId,
      branchId: dto.branchId,
      resourceId: dto.resourceId,
      staffId: dto.staffId,
      roomId: dto.roomId,
      sessionId: dto.sessionId,
      startTime: dto.startTime,
      notes: dto.notes,
      customerName: dto.customerName,
      customerEmail: dto.customerEmail,
      customerPhone: dto.customerPhone,
      partySize: dto.partySize,
      addons: dto.addons,
    });
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Get()
  @ApiQuery({
    name: 'status',
    required: false,
    description: 'Filter by status (PENDING, CONFIRMED, etc.)',
  })
  getMyBookings(@Req() req, @Query('status') status?: string) {
    return this.bookingService.getUserBookings(req.user.id, { status });
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Patch(':id/cancel')
  cancelBooking(@Param('id') id: string, @Req() req) {
    return this.bookingService.cancelBooking(id, req.user.id);
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Reschedule own booking to a new time' })
  rescheduleBooking(
    @Param('id') id: string,
    @Body() dto: RescheduleBookingDto,
    @Req() req,
  ) {
    return this.bookingService.rescheduleBooking(id, dto, req.user.id);
  }
}
