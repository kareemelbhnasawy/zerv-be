import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional } from 'class-validator';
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
    example: 'confirmed',
    enum: [
      'pending',
      'need_confirm',
      'confirmed',
      'attended',
      'cancelled',
      'no_show',
      'PENDING',
      'NEEDS_CONFIRMATION',
      'CONFIRMED',
      'ATTENDED',
      'COMPLETED',
      'CANCELLED',
      'NO_SHOW',
    ],
    description: 'Optional booking status (supports FE + DB status values)',
  })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({
    example: 'unpaid',
    enum: ['paid', 'unpaid', 'need_confirm', 'PAID', 'UNPAID'],
    description: 'Optional payment status (supports FE + DB values)',
  })
  @IsOptional()
  @IsString()
  paymentStatus?: string;

  @ApiPropertyOptional({
    example: 'instapay',
    enum: [
      'bank_transfer',
      'cash_on_arrival',
      'card_on_arrival',
      'online_payment',
      'instapay',
    ],
    description: 'Payment method',
  })
  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @ApiPropertyOptional({
    example: 'TXN-123456',
    description: 'Payment reference number',
  })
  @IsOptional()
  @IsString()
  paymentReference?: string;

  @ApiPropertyOptional({
    example: 'INSTA-98765',
    description: 'Instapay reference alias (stored as paymentReference)',
  })
  @IsOptional()
  @IsString()
  instapayReference?: string;
}
