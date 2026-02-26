import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsDateString,
  IsInt,
  Min,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { BookingAddonSelectionDto } from './booking-addon-selection.dto';

export class CreateBookingDto {
  @ApiProperty({ example: 'service-uuid', description: 'Service ID' })
  @IsString()
  serviceId: string;

  @ApiProperty({ example: 'branch-uuid', description: 'Branch ID' })
  @IsString()
  branchId: string;

  @ApiProperty({
    example: 'resource-uuid',
    description:
      'Legacy resource/staff ID alias. Prefer staffId for staff selection.',
    required: false,
  })
  @IsOptional()
  @IsString()
  resourceId?: string;

  @ApiProperty({
    example: 'staff-uuid',
    description:
      'Preferred staff ID. Supports auto-assign via null/empty/"no-preference".',
    required: false,
  })
  @IsOptional()
  @IsString()
  staffId?: string;

  @ApiProperty({
    example: 'room-uuid',
    description:
      'Preferred room/asset ID. Supports auto-assign via null/empty/"no-preference-room".',
    required: false,
  })
  @IsOptional()
  @IsString()
  roomId?: string;

  @ApiProperty({
    example: 'session-uuid',
    description:
      'Session ID - required for STATIC mode resources (pre-defined sessions like classes)',
    required: false,
  })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiProperty({
    example: '2024-12-25T10:00:00.000Z',
    description: 'Start time of the booking',
  })
  @IsDateString()
  startTime: string;

  @ApiProperty({
    example: 'Please prepare the room in advance',
    required: false,
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ example: 'John Doe', required: false })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiProperty({ example: 'john@example.com', required: false })
  @IsOptional()
  @IsString()
  customerEmail?: string;

  @ApiProperty({ example: '+201234567890', required: false })
  @IsOptional()
  @IsString()
  customerPhone?: string;

  @ApiProperty({
    example: 1,
    description: 'Number of participants for this booking',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  partySize?: number;

  @ApiProperty({
    required: false,
    type: [BookingAddonSelectionDto],
    description: 'Optional selected service addons with quantities',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BookingAddonSelectionDto)
  addons?: BookingAddonSelectionDto[];
}
