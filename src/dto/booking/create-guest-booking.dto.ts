import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsEmail,
  IsOptional,
  IsNotEmpty,
  IsInt,
  Min,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BookingAddonSelectionDto } from './booking-addon-selection.dto';

export class CreateGuestBookingDto {
  @ApiProperty({ example: 'service-uuid' })
  @IsString()
  @IsNotEmpty()
  serviceId: string;

  @ApiProperty({ example: 'branch-uuid' })
  @IsString()
  @IsNotEmpty()
  branchId: string;

  @ApiPropertyOptional({
    example: 'resource-uuid',
    description: 'Legacy resource/staff ID alias. Prefer staffId.',
  })
  @IsString()
  @IsOptional()
  resourceId?: string;

  @ApiPropertyOptional({
    example: 'staff-uuid',
    description:
      'Preferred staff ID. Supports auto-assign via null/empty/"no-preference".',
  })
  @IsString()
  @IsOptional()
  staffId?: string;

  @ApiPropertyOptional({
    example: 'room-uuid',
    description:
      'Preferred room/asset ID. Supports auto-assign via null/empty/"no-preference-room".',
  })
  @IsString()
  @IsOptional()
  roomId?: string;

  @ApiPropertyOptional({
    example: 'session-uuid',
    description:
      'Session ID - required for STATIC mode resources (pre-defined sessions like classes)',
  })
  @IsString()
  @IsOptional()
  sessionId?: string;

  @ApiProperty({ example: '2026-02-20T10:00:00.000Z' })
  @IsString()
  @IsNotEmpty()
  startTime: string;

  @ApiPropertyOptional({ example: 'Window seat please' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiProperty({ example: 'John Doe' })
  @IsString()
  @IsNotEmpty()
  customerName: string;

  @ApiProperty({ example: 'john@example.com' })
  @IsEmail()
  @IsNotEmpty()
  customerEmail: string;

  @ApiPropertyOptional({ example: '+201234567890' })
  @IsString()
  @IsOptional()
  customerPhone?: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Number of participants for this booking',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  partySize?: number;

  @ApiPropertyOptional({
    type: [BookingAddonSelectionDto],
    description: 'Optional selected service addons with quantities',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingAddonSelectionDto)
  addons?: BookingAddonSelectionDto[];
}
