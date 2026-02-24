import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNumber,
  Min,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceResourceRequirementDto } from './service-resource-requirement.dto';

export class CreateServiceDto {
  @ApiProperty({ example: 'Full Body Massage', description: 'Service name' })
  @IsString()
  name: string;

  @ApiProperty({
    example: 'A relaxing 60-minute massage session',
    required: false,
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 'Cairo, Egypt',
    description: 'Location of the service',
  })
  @IsString()
  location: string;

  @ApiProperty({ example: 100, description: 'Price of the service in USD' })
  @IsNumber()
  @Min(0)
  price: number;

  @ApiProperty({ example: 60, description: 'Duration in minutes' })
  @IsNumber()
  @Min(1)
  duration: number;

  @ApiProperty({
    example: '#3498DB',
    description: 'Hex color for calendar events',
    required: false,
  })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiProperty({
    example: ['cat-uuid-1', 'cat-uuid-2'],
    description: 'Optional list of category IDs to link',
    required: false,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categoryIds?: string[];

  @ApiProperty({
    example: ['branch-uuid-1', 'branch-uuid-2'],
    description: 'Optional list of branch IDs',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branchIds?: string[];

  @ApiProperty({
    example: ['asset-uuid-1', 'asset-uuid-2'],
    description: 'Optional list of asset IDs to link',
    required: false,
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gallery?: string[];

  @ApiProperty({
    example: [{ subType: 'ROOM', quantity: 1 }],
    description: 'Resource requirements for this service (e.g., requires 1 ROOM)',
    required: false,
    type: [ServiceResourceRequirementDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceResourceRequirementDto)
  resourceRequirements?: ServiceResourceRequirementDto[];
}
