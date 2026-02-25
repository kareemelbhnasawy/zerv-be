import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsBoolean, IsInt, Min } from 'class-validator';

export class UpdateBookingDto {
  @ApiPropertyOptional({
    example: 'confirmed',
    description:
      'Booking status (supports FE values: confirmed|pending|attended|cancelled|need_confirm|no_show and DB values)',
  })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({
    example: 'paid',
    description:
      'Payment status (supports FE values: paid|unpaid|need_confirm and DB values)',
  })
  @IsOptional()
  @IsString()
  paymentStatus?: string;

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

  @ApiPropertyOptional({
    example: 'instapay',
    description:
      'Payment method (bank_transfer, cash_on_arrival, card_on_arrival, online_payment, instapay)',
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

  @ApiPropertyOptional({
    example: 2,
    description: 'Number of participants',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  partySize?: number;
}
