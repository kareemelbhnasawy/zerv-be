import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsEnum } from 'class-validator';
import { CreateGuestBookingDto } from './create-guest-booking.dto';

export class CreateAdminBookingDto extends CreateGuestBookingDto {
  @ApiPropertyOptional({
    example: 'user-uuid',
    description: 'Link to existing user',
  })
  @IsString()
  @IsOptional()
  userId?: string;

  @ApiPropertyOptional({
    example: 'CONFIRMED',
    enum: ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'],
    description: 'Force a specific status',
  })
  @IsString()
  @IsOptional()
  status?: string;
}
