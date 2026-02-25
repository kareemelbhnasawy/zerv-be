import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class GetWaitlistQueryDto {
  @ApiPropertyOptional({ example: 'branch-uuid' })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({ example: 'service-uuid' })
  @IsOptional()
  @IsString()
  serviceId?: string;

  @ApiPropertyOptional({ example: 'resource-uuid' })
  @IsOptional()
  @IsString()
  resourceId?: string;

  @ApiPropertyOptional({ example: 'session-uuid' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({
    example: '2026-03-01',
    description: 'Date filter (UTC day window)',
  })
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional({
    example: '2026-03-01T10:00:00.000Z',
    description: 'Exact slot start datetime filter',
  })
  @IsOptional()
  @IsDateString()
  slotStart?: string;

  @ApiPropertyOptional({
    example: 'active',
    enum: ['active', 'notified', 'left', 'expired', 'booked'],
  })
  @IsOptional()
  @IsIn(['active', 'notified', 'left', 'expired', 'booked'])
  status?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}
