import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  Matches,
  IsDateString,
} from 'class-validator';

export class UpdateScheduleExceptionDto {
  @ApiPropertyOptional({
    example: '2026-03-20',
    description: 'Date of the exception (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString()
  date?: string;

  @ApiPropertyOptional({
    example: '09:00',
    description: 'Start time (HH:mm) - null/omitted for whole day',
  })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'startTime must be in HH:mm format',
  })
  startTime?: string;

  @ApiPropertyOptional({
    example: '17:00',
    description: 'End time (HH:mm) - null/omitted for whole day',
  })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'endTime must be in HH:mm format',
  })
  endTime?: string;

  @ApiPropertyOptional({ example: 'Holiday rule update' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    example: false,
    description: 'false = blocked/off, true = extra availability',
  })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiPropertyOptional({
    example: 'resource-uuid',
    description: 'Resource ID for a resource-scope exception',
  })
  @IsOptional()
  @IsString()
  resourceId?: string;

  @ApiPropertyOptional({
    example: 'branch-uuid',
    description: 'Branch ID for a branch-scope exception',
  })
  @IsOptional()
  @IsString()
  branchId?: string;
}
