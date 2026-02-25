import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';

export class LeaveWaitlistDto {
  @ApiProperty({ example: 'waitlist-entry-uuid' })
  @IsString()
  entryId: string;

  @ApiPropertyOptional({ example: 'I found another time slot' })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({ example: 'john@example.com' })
  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @ApiPropertyOptional({ example: '+201234567890' })
  @IsOptional()
  @IsString()
  customerPhone?: string;
}
