import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { BookingStatus } from '@prisma/client';

@Injectable()
export class AdminDashboardService {
  constructor(private prisma: PrismaService) {}

  async getStats(currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const businessId = admin.businessId;

    const now = new Date();

    // 1. Upcoming Bookings (Pending/Confirmed, in future)
    const upcomingBookings = await this.prisma.booking.count({
      where: {
        branch: { businessId },
        startTime: { gte: now },
        status: { in: ['PENDING', 'CONFIRMED'] as BookingStatus[] },
      },
    });

    // 2. Completed Bookings
    const completedBookings = await this.prisma.booking.count({
      where: {
        branch: { businessId },
        status: BookingStatus.COMPLETED,
      },
    });

    // 3. Revenue (Sum of price of completed bookings)
    // Note: This matches simple revenue model. If checking paymentStatus, logic would change.
    const completedBookingItems = await this.prisma.booking.findMany({
      where: {
        branch: { businessId },
        status: BookingStatus.COMPLETED,
      },
      include: {
        service: {
          select: { price: true },
        },
      },
    });

    const revenue = completedBookingItems.reduce(
      (sum, booking) => sum + (booking.service?.price || 0),
      0,
    );

    // 4. Average Rating
    const reviews = await this.prisma.review.aggregate({
      where: { businessId },
      _avg: {
        rating: true,
      },
      _count: {
        rating: true,
      },
    });

    return {
      upcomingBookings,
      completedBookings,
      revenue,
      averageRating: reviews._avg.rating || 0,
      totalReviews: reviews._count.rating || 0,
    };
  }
}
