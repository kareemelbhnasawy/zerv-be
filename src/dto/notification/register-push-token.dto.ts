import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class RegisterPushTokenDto {
  @ApiProperty({
    example: 'fcm_device_token',
    description: 'FCM device token issued by Firebase client SDK',
  })
  @IsString()
  token: string;

  @ApiProperty({
    example: 'web',
    enum: ['web', 'ios', 'android'],
    description: 'Client platform type',
  })
  @IsString()
  @IsIn(['web', 'ios', 'android'])
  platform: 'web' | 'ios' | 'android';

  @ApiPropertyOptional({
    example: 'browser-device-123',
    description: 'Optional stable device identifier from the client',
  })
  @IsOptional()
  @IsString()
  deviceId?: string;

  @ApiPropertyOptional({
    example: '1.2.0',
    description: 'Optional app/web app version',
  })
  @IsOptional()
  @IsString()
  appVersion?: string;

  @ApiPropertyOptional({
    example: 'en-US',
    description: 'Optional locale reported by client',
  })
  @IsOptional()
  @IsString()
  locale?: string;
}
