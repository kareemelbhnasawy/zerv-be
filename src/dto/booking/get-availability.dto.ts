import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsDateString } from 'class-validator';

export class GetAvailabilityDto {
  @ApiProperty({ example: 'service-uuid', description: 'Service ID' })
  @IsString()
  serviceId: string;

  @ApiProperty({ example: 'branch-uuid', description: 'Branch ID' })
  @IsString()
  branchId: string;

  @ApiProperty({
    example: '2024-12-25',
    description: 'Date to check availability (YYYY-MM-DD)',
  })
  @IsDateString()
  date: string;

  @ApiProperty({
    example: 'resource-uuid',
    description:
      'Specific resource ID (optional - returns all if not provided)',
    required: false,
  })
  @IsOptional()
  @IsString()
  resourceId?: string;
}
