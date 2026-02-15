import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumberString, IsOptional, IsString } from 'class-validator';

export class GetBusinessQueryDto {
  @ApiPropertyOptional({
    example: 1,
    description: 'Page number (starting from 1)',
  })
  @IsOptional()
  @IsNumberString()
  page?: string;

  @ApiPropertyOptional({
    example: 10,
    description: 'Items per page',
  })
  @IsOptional()
  @IsNumberString()
  pageSize?: string;

  @ApiPropertyOptional({
    example: 'cat-uuid',
    description: 'Category UUID',
  })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({
    example: 0,
    description: 'Price From',
  })
  @IsOptional()
  @IsNumberString()
  priceFrom?: string;

  @ApiPropertyOptional({
    example: 999999,
    description: 'Price To',
  })
  @IsOptional()
  @IsNumberString()
  priceTo?: string;

  @ApiPropertyOptional({
    example: 'Full Body',
    description: 'Search term for business name or service name',
  })
  @IsOptional()
  @IsString()
  search?: string;
}
