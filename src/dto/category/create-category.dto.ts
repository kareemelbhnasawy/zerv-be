import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CreateCategoryDto {
  @ApiProperty({
    example: 'Spa & Wellness',
    description: 'Name of the category',
  })
  @IsString()
  @MinLength(2)
  name: string;
}
