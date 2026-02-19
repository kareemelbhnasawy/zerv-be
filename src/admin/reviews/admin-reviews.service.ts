import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AdminReviewsService {
  constructor(private prisma: PrismaService) {}

  async findAll(user: any) {
    // Assuming user is an admin for a business
    // We need to fetch businessId for the admin user
    const admin = await this.prisma.admin.findUnique({
      where: { email: user.email },
    });

    if (!admin) throw new NotFoundException('Admin not found');

    return this.prisma.review.findMany({
      where: { businessId: admin.businessId },
      include: { user: true, service: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async reply(id: string, reply: string) {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');

    return this.prisma.review.update({
      where: { id },
      data: { reply },
    });
  }

  async flag(id: string, reason?: string) {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');

    return this.prisma.review.update({
      where: { id },
      data: {
        flagged: true,
        flagReason: reason || null,
      },
    });
  }
}
