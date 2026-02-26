import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsArray,
  IsNumber,
  IsBoolean,
  IsObject,
} from 'class-validator';

export class UpdateBranchDto {
  @ApiProperty({ example: 'branch-uuid', description: 'Branch uuid' })
  @IsString()
  id: string;

  @ApiProperty({ example: 'Heliopolis Branch', description: 'Branch name', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({
    example: '20 Thawra Street, Heliopolis, Cairo',
    required: false,
  })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({
    example: 'branch@example.com',
    required: false,
  })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiProperty({ example: 'Cairo', required: false })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiProperty({ example: 'Egypt', required: false })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiProperty({
    example: '20 Thawra Street, Heliopolis, Cairo, Egypt',
    required: false,
  })
  @IsOptional()
  @IsString()
  formattedAddress?: string;

  @ApiProperty({
    example: 'ChIJi8MeVt6YWBQRxY5rRkrxD6A',
    required: false,
  })
  @IsOptional()
  @IsString()
  placeId?: string;

  @ApiProperty({
    example: 'Africa/Cairo',
    required: false,
  })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty({
    example: '+201234567890',
    required: false,
  })
  @IsOptional()
  @IsString()
  mobile?: string;

  @ApiProperty({
    example: 30.0626,
    description: 'Latitude coordinate',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiProperty({
    example: 31.2497,
    description: 'Longitude coordinate',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiProperty({
    description: 'Per-branch working hours metadata',
    required: false,
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  @IsObject()
  workingHours?: Record<string, any>;

  @ApiProperty({
    example: true,
    required: false,
    description: 'Whether branch is active',
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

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
    example: ['asset-uuid-1', 'asset-uuid-2'],
    description: 'Optional list of asset IDs to link',
    required: false,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gallery?: string[];
}
