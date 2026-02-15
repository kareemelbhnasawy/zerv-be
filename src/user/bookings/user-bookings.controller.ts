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
} from '@nestjs/common';
import { BookingService } from 'src/booking/booking.service';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateBookingDto } from 'src/dto/booking/create-booking.dto';
import { GetAvailabilityDto } from 'src/dto/booking/get-availability.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';

@ApiTags('Bookings')
@Controller('bookings')
export class UserBookingsController {
  constructor(private readonly bookingService: BookingService) {}

  @Get('availability')
  getAvailability(@Query() dto: GetAvailabilityDto) {
    return this.bookingService.getAvailability(dto);
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Post()
  createBooking(@Body() dto: CreateBookingDto, @Req() req) {
    return this.bookingService.createBooking(dto, req.user.id);
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Get()
  getMyBookings(@Req() req) {
    return this.bookingService.getUserBookings(req.user.id);
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Patch(':id/cancel')
  cancelBooking(@Param('id') id: string, @Req() req) {
    return this.bookingService.cancelBooking(id, req.user.id);
  }
}
