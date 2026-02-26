import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateServiceAddonDto {
  @ApiProperty({ example: 'Hot Stones' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 'Add hot stones to the massage session' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 15, description: 'Addon price' })
  @IsNumber()
  @Min(0)
  @Max(1000000)
  price: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
