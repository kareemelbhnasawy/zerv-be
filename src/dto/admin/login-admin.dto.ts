import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginAdminDto {
  @ApiProperty({
    example: 'manager@example.com',
    description: 'Business admin email address',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    example: 'securePass123',
    description: 'Business admin password',
  })
  @IsString()
  @MinLength(8)
  password: string;
}
