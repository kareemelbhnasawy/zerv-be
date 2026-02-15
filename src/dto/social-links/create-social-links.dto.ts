import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUrl } from 'class-validator';

export class CreateSocialLinkDto {
  @ApiProperty({
    example: 'facebook',
    description:
      'The name of the social platform (e.g., facebook, instagram, twitter)',
  })
  @IsString()
  platform: string;

  @ApiProperty({
    example: 'https://facebook.com/mybusiness',
    description: 'The URL of the social platform',
  })
  @IsUrl()
  url: string;
}
