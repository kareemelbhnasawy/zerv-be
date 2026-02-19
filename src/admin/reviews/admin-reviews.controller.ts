import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
} from '@nestjs/common';
import { AdminReviewsService } from './admin-reviews.service';
import { ReplyReviewDto } from './dto/reply-review.dto';
import { FlagReviewDto } from './dto/flag-review.dto';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiTags('Admin - Reviews')
@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@Controller('admin/reviews')
export class AdminReviewsController {
  constructor(private readonly reviewsService: AdminReviewsService) {}

  @Get()
  @ApiOperation({ summary: 'Get all reviews for the business' })
  findAll(@Req() req) {
    return this.reviewsService.findAll(req.user);
  }

  @Post(':id/reply')
  @ApiOperation({ summary: 'Reply to a review' })
  reply(@Param('id') id: string, @Body() dto: ReplyReviewDto) {
    return this.reviewsService.reply(id, dto.reply);
  }

  @Post(':id/flag')
  @ApiOperation({ summary: 'Flag a review' })
  flag(@Param('id') id: string, @Body() dto: FlagReviewDto) {
    return this.reviewsService.flag(id, dto.reason);
  }
}
