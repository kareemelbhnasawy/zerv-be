import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsInt, Min, IsEnum } from 'class-validator';

export enum AssetSubType {
  ROOM = 'ROOM',
  EQUIPMENT = 'EQUIPMENT',
}

export enum BookingMode {
  STATIC = 'STATIC',   // Pre-defined sessions (e.g., "Zumba 2pm-4pm", "Doctor slot")
  DYNAMIC = 'DYNAMIC', // Flexible booking within working hours (default)
}

export class CreateAssetDto {
  @ApiProperty({ example: 'Tennis Court 1', description: 'Asset name' })
  @IsString()
  name: string;

  @ApiProperty({
    example: 'ROOM',
    description: 'Sub-type of asset (ROOM or EQUIPMENT). Only applicable for ASSET type resources.',
    required: false,
    enum: AssetSubType,
  })
  @IsOptional()
  @IsEnum(AssetSubType)
  subType?: AssetSubType;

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
    example: 'Indoor tennis court with synthetic surface',
    required: false,
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 'branch-uuid-1',
    description: 'Branch ID to link the asset to',
  })
  @IsString()
  branchId: string;

  @ApiProperty({
    example: 4,
    description: 'Maximum concurrent bookings (e.g., 4 players for tennis court)',
    default: 1,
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
