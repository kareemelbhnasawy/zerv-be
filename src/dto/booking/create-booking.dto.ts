import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsDateString } from 'class-validator';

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
      'Resource ID (staff or asset) - optional, will auto-assign if not provided',
    required: false,
  })
  @IsOptional()
  @IsString()
  resourceId?: string;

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
}
