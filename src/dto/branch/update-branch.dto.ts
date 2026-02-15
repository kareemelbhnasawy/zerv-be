import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsArray } from 'class-validator';

export class UpdateBranchDto {
  @ApiProperty({ example: 'branch-uuid', description: 'Branch uuid' })
  @IsString()
  id: string;

  @ApiProperty({ example: 'Heliopolis Branch', description: 'Branch name' })
  @IsString()
  name: string;

  @ApiProperty({
    example: '20 Thawra Street, Heliopolis, Cairo',
    required: false,
  })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({
    example: '+201234567890',
    required: false,
  })
  @IsOptional()
  @IsString()
  mobile?: string;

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
