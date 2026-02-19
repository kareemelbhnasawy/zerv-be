import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AdminSettingsService {
  constructor(private prisma: PrismaService) {}

  async getSettings(currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const settings = await this.prisma.businessSettings.findUnique({
      where: { businessId: admin.businessId },
    });

    // Return empty defaults if none exist yet
    return (
      settings || {
        businessId: admin.businessId,
        bookingPolicies: {},
        paymentSettings: {},
        notificationSettings: {},
        schedulingSettings: {},
        customerSettings: {},
      }
    );
  }

  async upsertSettings(currentUser: any, data: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    return this.prisma.businessSettings.upsert({
      where: { businessId: admin.businessId },
      create: {
        businessId: admin.businessId,
        ...data,
      },
      update: data,
    });
  }
}
