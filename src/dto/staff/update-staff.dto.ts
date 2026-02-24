import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsInt, IsBoolean, Min, IsEnum, IsDateString, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

export enum BookingMode {
  STATIC = 'STATIC',
  DYNAMIC = 'DYNAMIC',
}

export class UpdateStaffDto {
  @ApiProperty({ example: 'staff-uuid', description: 'Staff uuid' })
  @IsString()
  id: string;

  @ApiProperty({
    example: 'STATIC',
    description: 'Booking mode: STATIC (pre-defined sessions) or DYNAMIC (flexible booking). Mode changes take effect after the last existing booking.',
    required: false,
    enum: BookingMode,
  })
  @IsOptional()
  @IsEnum(BookingMode)
  bookingMode?: BookingMode;

  @ApiProperty({
    example: '2026-03-01',
    description: 'Date when the booking mode change becomes effective. If not provided, system calculates based on last booking.',
    required: false,
  })
  @IsOptional()
  @IsDateString()
  bookingModeEffectiveDate?: string;

  @ApiProperty({
    example: 'Kareem Gamal',
    description: 'Staff name',
    required: false,
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    example: 'Senior Therapist',
    description: 'Job title / role',
    required: false,
  })
  @IsOptional()
  @IsString()
  title?: string;

  @ApiProperty({
    example: '+201234567890',
    required: false,
  })
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiProperty({
    example: 'staff@example.com',
    required: false,
  })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({
    example: 'branch-uuid-1',
    description: 'Branch ID to link the staff member to',
    required: false,
  })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiProperty({
    example: ['service-uuid-1', 'service-uuid-2'],
    description: 'Optional list of service IDs to link',
    required: false,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serviceIds?: string[];

  @ApiProperty({
    example: 'asset-uuid',
    description: 'Asset file uuid for profile photo',
    required: false,
  })
  @IsOptional()
  @IsString()
  profilePhoto?: string;

  @ApiProperty({
    example: '#4A90D9',
    description: 'Hex color for calendar display',
    required: false,
  })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiProperty({
    example: 'Experienced massage therapist',
    description: 'Staff description',
    required: false,
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: true,
    description: 'Whether this staff member is active',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({
    example: 30,
    description: 'Slot interval in minutes',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(5)
  slotInterval?: number;

  @ApiProperty({
    example: 60,
    description: 'Slot duration in minutes (null = use service duration)',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(5)
  slotDuration?: number;

  @ApiProperty({
    example: null,
    description: 'Set to null to cancel a pending booking mode transition. Requires validation that no bookings exist in the pending period.',
    required: false,
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }) => (value === null ? null : value))
  @ValidateIf((o) => o.pendingBookingMode !== null)
  @IsEnum(BookingMode)
  pendingBookingMode?: BookingMode | null;
}
