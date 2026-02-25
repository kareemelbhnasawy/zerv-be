import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class RescheduleBookingDto {
  @ApiProperty({
    example: '2026-02-20T14:00:00.000Z',
    description: 'New start time for the booking',
  })
  @IsString()
  @IsNotEmpty()
  startTime: string;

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
      'Optional new staff ID. Supports auto-assign via null/empty/"no-preference".',
  })
  @IsString()
  @IsOptional()
  staffId?: string;

  @ApiPropertyOptional({
    example: 'room-uuid',
    description:
      'Optional new room ID. Supports auto-assign via null/empty/"no-preference-room".',
  })
  @IsString()
  @IsOptional()
  roomId?: string;
}
