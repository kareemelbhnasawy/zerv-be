import { IsString, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class FlagReviewDto {
  @ApiProperty({
    example: 'Inappropriate content',
    description: 'Reason for flagging the review',
    required: false,
  })
  @IsOptional()
  @IsString()
  reason?: string;
}
