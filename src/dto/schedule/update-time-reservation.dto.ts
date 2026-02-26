import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateTimeReservationDto {
  @ApiPropertyOptional({ example: 'branch-id' })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({ example: '2026-03-10T09:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  startTime?: string;

  @ApiPropertyOptional({ example: '2026-03-10T12:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  endTime?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['staff-resource-id-1', 'staff-resource-id-2'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  staffIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    example: ['room-resource-id-1'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roomIds?: string[];

  @ApiPropertyOptional({ example: 'Training block' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ example: 'Reserved for onboarding session' })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Reject if overlaps existing reservation entries',
  })
  @IsOptional()
  @IsBoolean()
  rejectOverlaps?: boolean;
}
