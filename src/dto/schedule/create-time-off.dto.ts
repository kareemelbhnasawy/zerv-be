import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
} from 'class-validator';

export enum TimeOffApprovalStatusDto {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export class CreateTimeOffDto {
  @ApiProperty({ example: 'staff-resource-id' })
  @IsString()
  staffId: string;

  @ApiPropertyOptional({
    example: 'branch-id',
    description: 'Optional explicit branch ID. If omitted, staff branch is used.',
  })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiProperty({ example: '2026-03-10T09:00:00.000Z' })
  @IsDateString()
  startTime: string;

  @ApiProperty({ example: '2026-03-10T17:00:00.000Z' })
  @IsDateString()
  endTime: string;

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
    example: TimeOffApprovalStatusDto.PENDING,
  })
  @IsOptional()
  @IsEnum(TimeOffApprovalStatusDto)
  approvalStatus?: TimeOffApprovalStatusDto;

  @ApiPropertyOptional({
    example: true,
    description: 'Reject if overlaps existing time-off entries for same staff',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  rejectOverlaps?: boolean;
}
