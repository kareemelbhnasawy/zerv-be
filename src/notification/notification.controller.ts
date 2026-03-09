import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { NotificationService } from './notification.service';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RegisterPushTokenDto } from 'src/dto/notification/register-push-token.dto';
import { UnregisterPushTokenDto } from 'src/dto/notification/unregister-push-token.dto';

@ApiTags('Notifications')
@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'))
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @ApiOperation({ summary: 'Get user/admin notifications' })
  findAll(@Req() req) {
    return this.notificationService.findAll(req.user);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  markAsRead(@Param('id') id: string) {
    return this.notificationService.markAsRead(id);
  }

  @Post('push-tokens')
  @ApiOperation({
    summary: 'Register or refresh a push token for current user/admin',
  })
  @ApiBody({ type: RegisterPushTokenDto })
  registerPushToken(@Body() dto: RegisterPushTokenDto, @Req() req) {
    return this.notificationService.registerToken(req.user, dto);
  }

  @Delete('push-tokens')
  @ApiOperation({ summary: 'Unregister a push token for current user/admin' })
  @ApiBody({ type: UnregisterPushTokenDto })
  unregisterPushToken(@Body() dto: UnregisterPushTokenDto, @Req() req) {
    return this.notificationService.unregisterToken(req.user, dto);
  }
}
