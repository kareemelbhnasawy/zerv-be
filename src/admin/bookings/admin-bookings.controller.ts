import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { BookingService } from 'src/booking/booking.service';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

class UpdateBookingStatusDto {
  @ApiProperty({
    example: 'CONFIRMED',
    description: 'New status (PENDING, CONFIRMED, CANCELLED, COMPLETED, NO_SHOW)',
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

  @Get()
  getBusinessBookings(@Req() req) {
    return this.bookingService.getBusinessBookings(req.user);
  }

  @Patch(':id/status')
  updateBookingStatus(
    @Param('id') id: string,
    @Body() dto: UpdateBookingStatusDto,
    @Req() req,
  ) {
    return this.bookingService.updateBookingStatus(id, dto.status, req.user);
  }
}
