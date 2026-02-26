import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
} from 'class-validator';
import { TimeOffApprovalStatusDto } from './create-time-off.dto';

export class UpdateTimeOffDto {
  @ApiPropertyOptional({ example: '2026-03-10T09:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  startTime?: string;

  @ApiPropertyOptional({ example: '2026-03-10T17:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  endTime?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  allDay?: boolean;

  @ApiPropertyOptional({ example: 'Vacation' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ example: 'Family trip' })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({
    enum: TimeOffApprovalStatusDto,
    example: TimeOffApprovalStatusDto.APPROVED,
  })
  @IsOptional()
  @IsEnum(TimeOffApprovalStatusDto)
  approvalStatus?: TimeOffApprovalStatusDto;

  @ApiPropertyOptional({
    example: true,
    description: 'Reject if overlaps existing time-off entries for same staff',
  })
  @IsOptional()
  @IsBoolean()
  rejectOverlaps?: boolean;
}
