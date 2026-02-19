import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, MinLength } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({
    example: 'Spa & Wellness',
    description: 'Name of the category',
  })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({
    example: 'spa',
    description: 'Icon name for the category',
    required: false,
  })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiProperty({
    example: 'spa-wellness',
    description: 'URL-friendly slug (auto-generated from name if not provided)',
    required: false,
  })
  @IsOptional()
  @IsString()
  slug?: string;
}
