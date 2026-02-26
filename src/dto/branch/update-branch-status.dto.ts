import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateBranchStatusDto {
  @ApiProperty({
    example: false,
    description: 'Whether the branch should be active',
  })
  @IsBoolean()
  isActive: boolean;
}
