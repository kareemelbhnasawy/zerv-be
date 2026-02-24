import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsEnum, IsOptional, IsInt, Min, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export enum AssetSubType {
  ROOM = 'ROOM',
  EQUIPMENT = 'EQUIPMENT',
}

export class ServiceResourceRequirementDto {
  @ApiProperty({
    example: 'ROOM',
    description: 'The type of asset required (ROOM or EQUIPMENT)',
    enum: AssetSubType,
  })
  @IsEnum(AssetSubType)
  subType: AssetSubType;

  @ApiPropertyOptional({
    example: 1,
    description: 'How many units of this asset type are needed per booking',
    default: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}

export class CreateServiceResourceRequirementDto {
  @ApiProperty({ example: 'service-uuid', description: 'Service ID' })
  @IsString()
  serviceId: string;

  @ApiProperty({
    example: 'ROOM',
    description: 'The type of asset required (ROOM or EQUIPMENT)',
    enum: AssetSubType,
  })
  @IsEnum(AssetSubType)
  subType: AssetSubType;

  @ApiPropertyOptional({
    example: 1,
    description: 'How many units of this asset type are needed per booking',
    default: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}

export class UpdateServiceResourceRequirementDto {
  @ApiProperty({ example: 'requirement-uuid', description: 'Requirement ID' })
  @IsString()
  id: string;

  @ApiPropertyOptional({
    example: 'ROOM',
    description: 'The type of asset required (ROOM or EQUIPMENT)',
    enum: AssetSubType,
  })
  @IsOptional()
  @IsEnum(AssetSubType)
  subType?: AssetSubType;

  @ApiPropertyOptional({
    example: 2,
    description: 'How many units of this asset type are needed per booking',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}
