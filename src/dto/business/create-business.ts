import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { CreateAdminDto } from '../admin/create-admin.dto';
import { CreateSocialLinkDto } from '../social-links/create-social-links.dto';
import { Type } from 'class-transformer';

export class CreateBusinessDto {
  @ApiProperty({
    example: 'Bookly Salon',
    description: 'Name of the business',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: 'info@bookly.com',
    description: 'Business email address (optional)',
    required: false,
  })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiProperty({
    example: 'A modern beauty salon offering hair and spa services.',
    description: 'Business description (optional)',
    required: false,
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    type: [CreateSocialLinkDto],
    description: 'List of social media links for the business',
    example: [
      { platform: 'facebook', url: 'https://facebook.com/hotellux' },
      { platform: 'instagram', url: 'https://instagram.com/hotellux' },
    ],
  })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateSocialLinkDto)
  @ArrayMaxSize(10, { message: 'A maximum of 10 social links are allowed.' })
  socialLinks?: CreateSocialLinkDto[];

  @ApiProperty({
    type: () => CreateAdminDto,
    description: 'Owner admin details for the business',
  })
  @IsNotEmpty()
  owner: CreateAdminDto;
}
