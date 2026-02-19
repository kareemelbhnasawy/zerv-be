import {
  IsString,
  IsNotEmpty,
  IsInt,
  Min,
  Max,
  Matches,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateResourceAssignmentDto {
  @ApiProperty({ example: 'staff-uuid' })
  @IsString()
  @IsNotEmpty()
  staffId: string;

  @ApiProperty({ example: 'asset-uuid' })
  @IsString()
  @IsNotEmpty()
  assetId: string;

  @ApiProperty({ example: 1, description: 'Day of week (0-6)' })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @ApiProperty({
    example: '09:00',
    pattern: '^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$',
  })
  @IsString()
  @Matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
  startTime: string;

  @ApiProperty({
    example: '17:00',
    pattern: '^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$',
  })
  @IsString()
  @Matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/)
  endTime: string;
}
