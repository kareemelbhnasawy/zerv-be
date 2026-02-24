import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsEmail,
  ValidateNested,
  IsNotEmpty,
  arrayMaxSize,
  ArrayMaxSize,
} from 'class-validator';
import { CreateSocialLinkDto } from '../social-links/create-social-links.dto';
import { Type } from 'class-transformer';

export class UpdateBusinessRequestDto {
  @ApiProperty({
    example: 'xxxxxxxxxxxxxxxxxxxxxxxx',
    description: 'Business ID',
  })
  @IsString()
  @IsNotEmpty()
  id: string;

  @ApiProperty({ example: 'Updated Business Name', required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ example: 'newmail@business.com', required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ example: 'Updated description here', required: false })
  @IsOptional()
  @IsString()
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
    example: 'asset-uuid',
    description: 'Asset file uuid for logo',
    required: false,
  })
  @IsOptional()
  @IsString()
  logo?: string;

  @ApiProperty({
    example: 'asset-uuid',
    description: 'Asset file uuid for cover/banner image',
    required: false,
  })
  @IsOptional()
  @IsString()
  coverImage?: string;

  @ApiProperty({
    example: 'Africa/Cairo',
    description: 'IANA timezone string',
    required: false,
  })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiProperty({
    example: 'en',
    description: 'Language code (e.g., en, ar)',
    required: false,
  })
  @IsOptional()
  @IsString()
  language?: string;

  @ApiProperty({
    example: '+20 123 456 7890',
    description: 'Business phone number',
    required: false,
  })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({
    example: 'https://www.yourbusiness.com',
    description: 'Business website URL',
    required: false,
  })
  @IsOptional()
  @IsString()
  website?: string;

  @ApiProperty({
    example: 'luxe-beauty-salon',
    description: 'Public URL slug for the business',
    required: false,
  })
  @IsOptional()
  @IsString()
  slug?: string;
}
