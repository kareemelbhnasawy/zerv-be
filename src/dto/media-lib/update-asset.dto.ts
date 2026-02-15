import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, Min, IsOptional } from 'class-validator';

export class UpdateMediaAssetDto {
  @ApiProperty({
    example: 'semsema.png',
    description: 'File name',
    required: false,
  })
  @IsString()
  @IsOptional()
  fileName: string;

  @ApiProperty({
    example: 'image/png',
    description: 'MIME type of the file',
    required: false,
  })
  @IsString()
  @IsOptional()
  mimeType: string;

  @ApiProperty({
    example: 204800,
    description: 'File size in bytes',
    required: false,
  })
  @IsNumber()
  @IsOptional()
  @Min(1)
  size: number;
}
