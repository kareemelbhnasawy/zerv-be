import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, MinLength } from 'class-validator';

export class CreateSuperAdminDto {
  @ApiProperty({
    example: 'superadmin@bookly.com',
    description: 'Super Admin email address',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    example: 'password',
    description: 'Super Admin password',
    minLength: 8,
  })
  @IsNotEmpty()
  @MinLength(8)
  password: string;

  @ApiProperty({
    example: 'Bookly SuperAdmin',
    description: 'Super Admin name',
  })
  @IsNotEmpty()
  name: string;
}
