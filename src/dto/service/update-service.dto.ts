import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsNumber, Min, IsArray } from 'class-validator';

export class UpdateServiceDto {
  @ApiPropertyOptional({ example: 'XXXXXXXXXXXXXX', description: 'Service ID' })
  @IsString()
  id: string;

  @ApiPropertyOptional({
    example: 'Full Body Massage',
    description: 'Updated service name',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    example: 'A relaxing 60-minute massage session',
    description: 'Updated description',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    example: 'Cairo, Egypt',
    description: 'Updated location',
  })
  @IsOptional()
  @IsString()
  location?: string;

  @ApiPropertyOptional({ example: 120, description: 'Updated price' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({
    example: 90,
    description: 'Updated duration in minutes',
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  duration?: number;

  @ApiPropertyOptional({
    example: '#3498DB',
    description: 'Hex color for calendar events',
  })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional({
    example: ['cat-uuid-1', 'cat-uuid-2'],
    description: 'Updated list of category IDs (overwrites existing)',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categoryIds?: string[];

  @ApiPropertyOptional({
    example: ['branch-uuid-1', 'branch-uuid-2'],
    description: 'Updated list of branch IDs (overwrites existing)',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branchIds?: string[];

  @ApiPropertyOptional({
    example: ['asset-uuid-1', 'asset-uuid-2'],
    description: 'Optional list of asset IDs to link',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gallery?: string[];
}
