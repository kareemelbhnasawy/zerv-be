import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsUUID,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum CommissionType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED = 'FIXED',
}

export enum CommissionScope {
  SERVICE = 'SERVICE',
  PRODUCT = 'PRODUCT',
  GLOBAL = 'GLOBAL',
}

export class CreateCommissionDto {
  @ApiProperty({ example: 'clid...' })
  @IsUUID()
  staffId: string;

  @ApiProperty({ enum: CommissionType, example: 'PERCENTAGE' })
  @IsEnum(CommissionType)
  type: string;

  @ApiProperty({ example: 10 })
  @IsNumber()
  value: number;

  @ApiProperty({ enum: CommissionScope, example: 'SERVICE' })
  @IsEnum(CommissionScope)
  scope: string;

  @ApiProperty({ example: 'clid...', required: false })
  @IsOptional()
  @IsString()
  scopeId?: string;
}
