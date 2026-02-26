import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class BookingAddonSelectionDto {
  @ApiProperty({ example: 'service-addon-id' })
  @IsString()
  addonId: string;

  @ApiProperty({ example: 1, required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}
