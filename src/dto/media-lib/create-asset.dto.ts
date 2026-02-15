import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, Min } from 'class-validator';

export class CreateMediaAssetDto {
  @ApiProperty({
    example: 'semsema.png',
    description: 'File name',
    required: true,
  })
  @IsString()
  fileName: string;

  @ApiProperty({
    example: 'image/png',
    description: 'MIME type of the file',
    required: true,
  })
  @IsString()
  mimeType: string;

  @ApiProperty({
    example: 204800,
    description: 'File size in bytes',
    required: true,
  })
  @IsNumber()
  @Min(1)
  size: number;
}
