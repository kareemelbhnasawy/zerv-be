import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';
import { JoinWaitlistDto } from 'src/dto/waitlist/join-waitlist.dto';
import { LeaveWaitlistDto } from 'src/dto/waitlist/leave-waitlist.dto';
import { NotifyWaitlistDto } from 'src/dto/waitlist/notify-waitlist.dto';
import { GetWaitlistQueryDto } from 'src/dto/waitlist/get-waitlist-query.dto';
import { WaitlistService } from './waitlist.service';

@ApiTags('Waitlist')
@Controller('waitlist')
export class WaitlistController {
  constructor(private readonly waitlistService: WaitlistService) {}

  @Post('join')
  @ApiOperation({ summary: 'Join waitlist for a branch/service time slot' })
  join(@Body() dto: JoinWaitlistDto) {
    return this.waitlistService.join(dto);
  }

  @Delete('leave')
  @ApiOperation({ summary: 'Leave waitlist entry by ID and contact verification' })
  leave(@Body() dto: LeaveWaitlistDto) {
    return this.waitlistService.leave(dto);
  }

  @Get()
  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({
    summary: 'Get waitlist entries for the admin business with slot grouping',
  })
  getEntries(@Req() req, @Query() query: GetWaitlistQueryDto) {
    return this.waitlistService.getEntries(req.user, query);
  }

  @Post('notify')
  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({
    summary:
      'Notify waitlist entries (single entry by id, or next entries for a slot)',
  })
  notify(@Req() req, @Body() dto: NotifyWaitlistDto) {
    return this.waitlistService.notify(dto, req.user);
  }
}
