import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class UnregisterPushTokenDto {
  @ApiProperty({
    example: 'fcm_device_token',
    description: 'FCM device token to deactivate for current identity',
  })
  @IsString()
  token: string;
}
