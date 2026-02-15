import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray, IsInt, Min } from 'class-validator';

export class UpdateStaffDto {
  @ApiProperty({ example: 'staff-uuid', description: 'Staff uuid' })
  @IsString()
  id: string;

  @ApiProperty({
    example: 'Kareem Gamal',
    description: 'Staff name',
    required: false,
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    example: '+201234567890',
    required: false,
  })
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiProperty({
    example: 'staff@example.com',
    required: false,
  })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({
    example: 'branch-uuid-1',
    description: 'Branch ID to link the staff member to',
    required: false,
  })
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiProperty({
    example: ['service-uuid-1', 'service-uuid-2'],
    description: 'Optional list of service IDs to link',
    required: false,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serviceIds?: string[];

  @ApiProperty({
    example: 'asset-uuid',
    description: 'Asset file uuid for profile photo',
    required: false,
  })
  @IsOptional()
  @IsString()
  profilePhoto?: string;

  @ApiProperty({
    example: 30,
    description: 'Slot interval in minutes',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(5)
  slotInterval?: number;

  @ApiProperty({
    example: 60,
    description: 'Slot duration in minutes (null = use service duration)',
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(5)
  slotDuration?: number;
}
