import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsBoolean,
  Matches,
  IsDateString,
} from 'class-validator';

export class CreateScheduleExceptionDto {
  @ApiProperty({
    example: '2024-12-25',
    description: 'Date of the exception (YYYY-MM-DD)',
  })
  @IsDateString()
  date: string;

  @ApiProperty({
    example: '09:00',
    description: 'Start time (HH:mm) - null for whole day',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'startTime must be in HH:mm format',
  })
  startTime?: string;

  @ApiProperty({
    example: '17:00',
    description: 'End time (HH:mm) - null for whole day',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'endTime must be in HH:mm format',
  })
  endTime?: string;

  @ApiProperty({ example: 'Christmas Holiday', required: false })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiProperty({
    example: false,
    description: 'false = blocked/off, true = extra availability',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @ApiProperty({
    example: 'resource-uuid',
    description:
      'Resource ID (staff or asset). If set, this creates a resource-level exception.',
    required: false,
  })
  @IsOptional()
  @IsString()
  resourceId?: string;

  @ApiProperty({
    example: 'branch-uuid',
    description:
      'Branch ID for branch-level exception. If both resourceId and branchId are omitted, a business-wide holiday exception is created.',
    required: false,
  })
  @IsOptional()
  @IsString()
  branchId?: string;
}
