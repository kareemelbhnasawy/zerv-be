import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
} from 'class-validator';

export enum BookingStatusEnum {
  PENDING = 'PENDING',
  NEEDS_CONFIRMATION = 'NEEDS_CONFIRMATION',
  CONFIRMED = 'CONFIRMED',
  ATTENDED = 'ATTENDED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
  NO_SHOW = 'NO_SHOW',
}

export enum PaymentStatusEnum {
  UNPAID = 'UNPAID',
  PAID = 'PAID',
  REFUNDED = 'REFUNDED',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
}

export class UpdateBookingDto {
  @ApiPropertyOptional({
    example: 'CONFIRMED',
    description: 'Booking status',
    enum: BookingStatusEnum,
  })
  @IsOptional()
  @IsEnum(BookingStatusEnum)
  status?: BookingStatusEnum;

  @ApiPropertyOptional({
    example: 'PAID',
    description: 'Payment status',
    enum: PaymentStatusEnum,
  })
  @IsOptional()
  @IsEnum(PaymentStatusEnum)
  paymentStatus?: PaymentStatusEnum;

  @ApiPropertyOptional({
    example: 'TXN-123456',
    description: 'Payment reference number',
  })
  @IsOptional()
  @IsString()
  paymentReference?: string;

  @ApiPropertyOptional({
    example: 'CARD',
    description: 'Payment method (CARD, CASH, TRANSFER, etc.)',
  })
  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Mark booking as starred/important',
  })
  @IsOptional()
  @IsBoolean()
  isStarred?: boolean;

  @ApiPropertyOptional({
    example: 'VIP customer, prepare special treatment',
    description: 'Internal notes - only visible to staff',
  })
  @IsOptional()
  @IsString()
  businessNotes?: string;

  @ApiPropertyOptional({
    example: 'Customer prefers quiet room',
    description: 'Customer-facing notes',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
