import { IsEmail } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ForgetPassDto {
  @ApiProperty({
    example: 'user@example.com',
    description: 'The email of the user to verify',
  })
  @IsEmail()
  email: string;
}
