import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyAccountDto {
  @ApiProperty({
    example: 'user@example.com',
    description: 'The email of the user to verify',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    example: '123456',
    description: 'Verification code sent to the user via email',
  })
  @IsString()
  @IsNotEmpty()
  code: string;
}
