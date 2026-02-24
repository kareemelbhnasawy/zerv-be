import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateReviewDto } from 'src/dto/review/create-review.dto';

@Injectable()
export class UserReviewsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateReviewDto) {
    // Check user has a completed booking with this business
    const hasBooking = await this.prisma.booking.findFirst({
      where: {
        userId,
        branch: { businessId: dto.businessId },
        status: 'COMPLETED',
      },
    });

    if (!hasBooking) {
      throw new BadRequestException(
        'You can only review a business after completing a booking',
      );
    }

    // Check if user already reviewed this business
    const existingReview = await this.prisma.review.findFirst({
      where: { userId, businessId: dto.businessId },
    });

    if (existingReview) {
      throw new BadRequestException('You have already reviewed this business');
    }

    const review = await this.prisma.review.create({
      data: {
        userId,
        businessId: dto.businessId,
        rating: dto.rating,
        comment: dto.comment,
      },
      include: { user: { select: { firstName: true, lastName: true } } },
    });

    // Update business average rating
    const { _avg } = await this.prisma.review.aggregate({
      where: { businessId: dto.businessId },
      _avg: { rating: true },
    });

    await this.prisma.business.update({
      where: { id: dto.businessId },
      data: { rating: _avg.rating },
    });

    return review;
  }

  async findByBusiness(businessId: string) {
    return this.prisma.review.findMany({
      where: { businessId },
      include: {
        user: {
          select: { firstName: true, lastName: true, profilePhoto: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findMyReviews(userId: string) {
    return this.prisma.review.findMany({
      where: { userId },
      include: {
        business: {
          select: { id: true, name: true, logo: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
