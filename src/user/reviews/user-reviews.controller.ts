import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { UserReviewsService } from './user-reviews.service';
import { CreateReviewDto } from 'src/dto/review/create-review.dto';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiTags('Reviews')
@Controller('reviews')
export class UserReviewsController {
  constructor(private readonly reviewsService: UserReviewsService) {}

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Get('my')
  @ApiOperation({ summary: 'Get current user\'s reviews' })
  findMyReviews(@Req() req) {
    return this.reviewsService.findMyReviews(req.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'Get reviews for a business (public)' })
  @ApiQuery({ name: 'businessId', required: true })
  findByBusiness(@Query('businessId') businessId: string) {
    return this.reviewsService.findByBusiness(businessId);
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Post()
  @ApiOperation({ summary: 'Create a review for a business' })
  create(@Body() dto: CreateReviewDto, @Req() req) {
    return this.reviewsService.create(req.user.id, dto);
  }
}
