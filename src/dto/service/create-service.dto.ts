import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNumber,
  Min,
  Max,
  IsArray,
  ValidateNested,
  IsIn,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceResourceRequirementDto } from './service-resource-requirement.dto';
import { ServiceVariantDto } from './service-variant.dto';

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

  @ApiProperty({
    example: '10',
    description: "Service tax rate ('5'|'10'|'12'|'15'|'20'|'custom')",
    required: false,
  })
  @IsOptional()
  @IsIn(['5', '10', '12', '15', '20', 'custom'])
  taxRate?: string;

  @ApiProperty({
    example: 7.5,
    description: 'Custom tax rate percentage (0-100) when taxRate is custom',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  customTaxRate?: number;

  @ApiProperty({
    example: 20,
    description: 'Optional per-service deposit percentage (0-100)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  depositPercentage?: number;

  @ApiProperty({ example: 60, description: 'Duration in minutes' })
  @IsNumber()
  @Min(1)
  duration: number;

  @ApiProperty({
    example: 30,
    description: 'Booking interval in minutes (metadata)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  bookingInterval?: number;

  @ApiProperty({
    example: 10,
    description: 'Padding/buffer time in minutes (metadata)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  paddingTime?: number;

  @ApiProperty({
    example: 15,
    description: 'Processing/cleanup time in minutes (metadata)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  processingTime?: number;

  @ApiProperty({
    example: 1,
    description: 'Parallel clients supported by this service (metadata)',
    required: false,
  })
  @IsOptional()
  @IsNumber()
  @Min(1)
  parallelClients?: number;

  @ApiProperty({
    description: 'Optional client settings metadata',
    required: false,
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  @IsObject()
  clientSettings?: Record<string, any>;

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

  @ApiProperty({
    example: [{ name: 'Express', duration: 45, price: 80 }],
    description: 'Optional service variants',
    required: false,
    type: [ServiceVariantDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceVariantDto)
  variants?: ServiceVariantDto[];
}
