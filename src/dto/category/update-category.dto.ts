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
}
