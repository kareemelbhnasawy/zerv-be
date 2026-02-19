import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class NotificationService {
  constructor(private prisma: PrismaService) {}

  async findAll(currentUser: any) {
    // Determine if user is Admin or User
    const isAdmin = currentUser.role === 'ADMIN';

    const where: any = {};
    if (isAdmin) {
      const admin = await this.prisma.admin.findUnique({
        where: { id: currentUser.id },
      });
      if (admin) where.adminId = admin.businessId; // Notifications for business
    } else {
      where.userId = currentUser.id;
    }

    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async markAsRead(id: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });
    if (!notification) throw new NotFoundException('Notification not found');

    return this.prisma.notification.update({
      where: { id },
      data: { read: true },
    });
  }
}
