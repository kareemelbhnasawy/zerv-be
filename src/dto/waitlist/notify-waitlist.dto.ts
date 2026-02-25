import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class NotifyWaitlistDto {
  @ApiPropertyOptional({ example: 'waitlist-entry-uuid' })
  @IsOptional()
  @IsString()
  entryId?: string;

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
    example: '2026-03-01T10:00:00.000Z',
    description: 'Notify oldest ACTIVE entries for this exact slot',
  })
  @IsOptional()
  @IsDateString()
  slotStart?: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'How many entries to notify when using slot filters',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    example: 'A slot opened up. Reply to confirm your booking.',
  })
  @IsOptional()
  @IsString()
  message?: string;
}
