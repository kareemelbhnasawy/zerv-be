import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsEmail, IsOptional, IsNotEmpty } from 'class-validator';

export class CreateGuestBookingDto {
  @ApiProperty({ example: 'service-uuid' })
  @IsString()
  @IsNotEmpty()
  serviceId: string;

  @ApiProperty({ example: 'branch-uuid' })
  @IsString()
  @IsNotEmpty()
  branchId: string;

  @ApiPropertyOptional({ example: 'resource-uuid' })
  @IsString()
  @IsOptional()
  resourceId?: string;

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
}
