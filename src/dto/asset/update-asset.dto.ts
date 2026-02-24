import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsInt, Min, IsEnum, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

export enum AssetSubType {
  ROOM = 'ROOM',
  EQUIPMENT = 'EQUIPMENT',
}

export enum BookingMode {
  STATIC = 'STATIC',
  DYNAMIC = 'DYNAMIC',
}

export class UpdateAssetDto {
  @ApiProperty({ example: 'asset-uuid', description: 'Asset uuid' })
  @IsString()
  id: string;

  @ApiProperty({
    example: 'Tennis Court 1',
    description: 'Asset name',
    required: false,
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    example: 'ROOM',
    description: 'Sub-type of asset (ROOM or EQUIPMENT)',
    required: false,
    enum: AssetSubType,
  })
  @IsOptional()
  @IsEnum(AssetSubType)
  subType?: AssetSubType;

  @ApiProperty({
    example: 'Indoor tennis court with synthetic surface',
    required: false,
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 'branch-uuid-1',
    description: 'Branch ID to link the asset to',
    required: false,
  })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiProperty({
    example: 4,
    description: 'Maximum concurrent bookings',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxConcurrent?: number;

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
    example: 'asset-file-uuid',
    description: 'Asset file uuid for image',
    required: false,
  })
  @IsOptional()
  @IsString()
  image?: string;

  @ApiProperty({
    example: '#E74C3C',
    description: 'Hex color for calendar display',
    required: false,
  })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiProperty({
    example: 60,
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

  @ApiPropertyOptional({
    example: 'STATIC',
    description: 'Booking mode (STATIC or DYNAMIC)',
    enum: BookingMode,
  })
  @IsOptional()
  @IsEnum(BookingMode)
  bookingMode?: BookingMode;

  @ApiPropertyOptional({
    example: null,
    description: 'Set to null to cancel a pending booking mode transition. Requires validation that no bookings exist in the pending period.',
    enum: BookingMode,
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }) => (value === null ? null : value))
  @ValidateIf((o) => o.pendingBookingMode !== null)
  @IsEnum(BookingMode)
  pendingBookingMode?: BookingMode | null;

  @ApiPropertyOptional({
    example: '2026-03-01',
    description: 'When the booking mode change should take effect (if has future bookings)',
  })
  @IsOptional()
  @IsString()
  bookingModeEffectiveDate?: string;
}
