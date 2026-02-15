import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsInt, Min, Max, Matches } from 'class-validator';

export class CreateBreakDto {
  @ApiProperty({ example: 'Lunch Break', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    example: 1,
    description: 'Day of week (0=Sunday, 1=Monday, ..., 6=Saturday)',
  })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @ApiProperty({ example: '12:00', description: 'Start time (HH:mm)' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'startTime must be in HH:mm format',
  })
  startTime: string;

  @ApiProperty({ example: '13:00', description: 'End time (HH:mm)' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'endTime must be in HH:mm format',
  })
  endTime: string;

  @ApiProperty({
    example: 'resource-uuid',
    description: 'Resource ID (staff or asset) - branchId will be derived from resource',
    required: false,
  })
  @IsOptional()
  @IsString()
  resourceId?: string;

  @ApiProperty({
    example: 'branch-uuid',
    description: 'Branch ID (only needed for branch-level break, not required if resourceId is provided)',
    required: false,
  })
  @IsOptional()
  @IsString()
  branchId?: string;
}
