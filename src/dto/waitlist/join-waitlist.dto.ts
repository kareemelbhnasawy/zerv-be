import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class JoinWaitlistDto {
  @ApiProperty({ example: 'service-uuid' })
  @IsString()
  serviceId: string;

  @ApiProperty({ example: 'branch-uuid' })
  @IsString()
  branchId: string;

  @ApiProperty({
    example: '2026-03-01T10:00:00.000Z',
    description: 'Requested slot start datetime',
  })
  @IsDateString()
  slotStart: string;

  @ApiPropertyOptional({
    example: '2026-03-01T11:00:00.000Z',
    description: 'Requested slot end datetime',
  })
  @IsOptional()
  @IsDateString()
  slotEnd?: string;

  @ApiPropertyOptional({ example: 'resource-uuid' })
  @IsOptional()
  @IsString()
  resourceId?: string;

  @ApiPropertyOptional({ example: 'session-uuid' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ example: 'user-uuid' })
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  partySize?: number;

  @ApiPropertyOptional({ example: 'John Doe' })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional({ example: 'john@example.com' })
  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @ApiPropertyOptional({ example: '+201234567890' })
  @IsOptional()
  @IsString()
  customerPhone?: string;

  @ApiPropertyOptional({ example: 'Please notify me for any slot around 10 AM' })
  @IsOptional()
  @IsString()
  notes?: string;
}
