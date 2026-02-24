import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsInt, IsBoolean, Min, IsEnum } from 'class-validator';

export enum BookingMode {
  STATIC = 'STATIC',   // Pre-defined sessions (e.g., "Doctor slot 2pm-4pm")
  DYNAMIC = 'DYNAMIC', // Flexible booking within working hours (default)
}

export class CreateStaffDto {
  @ApiProperty({ example: 'Kareem Gamal', description: 'Staff name' })
  @IsString()
  name: string;

  @ApiProperty({
    example: 'DYNAMIC',
    description: 'Booking mode: STATIC (pre-defined sessions) or DYNAMIC (flexible booking)',
    required: false,
    enum: BookingMode,
    default: 'DYNAMIC',
  })
  @IsOptional()
  @IsEnum(BookingMode)
  bookingMode?: BookingMode;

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
  })
  @IsString()
  branchId: string;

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
    example: 30,
    description: 'Slot interval in minutes',
    required: false,
    default: 30,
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
}
