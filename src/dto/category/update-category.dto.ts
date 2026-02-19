import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, MinLength } from 'class-validator';

export class UpdateCategoryDto {
  @ApiProperty({
    example: 'xxxxxxxxxxxxxxxxxxxxxxxx',
    description: 'ID of the category',
  })
  @IsString()
  id: string;

  @ApiProperty({
    example: 'Spa & Wellness',
    description: 'Name of the category',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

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
    description: 'URL-friendly slug',
    required: false,
  })
  @IsOptional()
  @IsString()
  slug?: string;
}
