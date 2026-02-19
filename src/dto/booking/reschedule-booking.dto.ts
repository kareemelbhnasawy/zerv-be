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
    description: 'Optional new resource/staff member',
  })
  @IsString()
  @IsOptional()
  resourceId?: string;
}
