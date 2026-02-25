import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class ServiceVariantDto {
  @ApiPropertyOptional({
    example: 'Express',
    description: 'Optional variant label',
  })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ example: 45, description: 'Variant duration in minutes' })
  @IsNumber()
  @Min(1)
  duration: number;

  @ApiProperty({ example: 80, description: 'Variant price' })
  @IsNumber()
  @Min(0)
  price: number;
}
