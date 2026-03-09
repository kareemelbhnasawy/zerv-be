import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PushPlatform } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { RegisterPushTokenDto } from 'src/dto/notification/register-push-token.dto';
import { UnregisterPushTokenDto } from 'src/dto/notification/unregister-push-token.dto';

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

  private parsePlatform(platform: string): PushPlatform {
    const value = (platform || '').trim().toLowerCase();
    if (value === 'web') return PushPlatform.WEB;
    if (value === 'ios') return PushPlatform.IOS;
    if (value === 'android') return PushPlatform.ANDROID;
    throw new BadRequestException('Invalid platform. Use web, ios, or android');
  }

  private toClientPlatform(platform: PushPlatform): 'web' | 'ios' | 'android' {
    if (platform === PushPlatform.IOS) return 'ios';
    if (platform === PushPlatform.ANDROID) return 'android';
    return 'web';
  }

  async registerToken(currentUser: any, dto: RegisterPushTokenDto) {
    const token = (dto.token || '').trim();
    if (!token) {
      throw new BadRequestException('token is required');
    }

    const platform = this.parsePlatform(dto.platform);
    const now = new Date();
    const role = String(currentUser?.role || '').toUpperCase();

    let userId: string | null = null;
    let adminUserId: string | null = null;
    let businessId: string | null = null;

    if (role === 'ADMIN') {
      const admin = await this.prisma.admin.findUnique({
        where: { id: currentUser.id },
        select: { id: true, businessId: true },
      });
      if (!admin) {
        throw new NotFoundException('Admin not found');
      }
      adminUserId = admin.id;
      businessId = admin.businessId;
    } else if (role === 'USER') {
      const user = await this.prisma.user.findUnique({
        where: { id: currentUser.id },
        select: { id: true },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }
      userId = user.id;
    } else {
      throw new BadRequestException('Unsupported role for push token registration');
    }

    const saved = await this.prisma.pushToken.upsert({
      where: { token },
      create: {
        token,
        platform,
        provider: 'FCM',
        userId,
        adminUserId,
        businessId,
        deviceId: dto.deviceId?.trim() || null,
        appVersion: dto.appVersion?.trim() || null,
        locale: dto.locale?.trim() || null,
        isActive: true,
        failureCount: 0,
        invalidatedAt: null,
        lastSeenAt: now,
      },
      update: {
        platform,
        provider: 'FCM',
        userId,
        adminUserId,
        businessId,
        deviceId: dto.deviceId?.trim() || null,
        appVersion: dto.appVersion?.trim() || null,
        locale: dto.locale?.trim() || null,
        isActive: true,
        failureCount: 0,
        invalidatedAt: null,
        lastSeenAt: now,
      },
      select: {
        id: true,
        token: true,
        platform: true,
        isActive: true,
        lastSeenAt: true,
      },
    });

    return {
      id: saved.id,
      token: saved.token,
      platform: this.toClientPlatform(saved.platform),
      isActive: saved.isActive,
      lastSeenAt: saved.lastSeenAt,
    };
  }

  async unregisterToken(currentUser: any, dto: UnregisterPushTokenDto) {
    const token = (dto.token || '').trim();
    if (!token) {
      throw new BadRequestException('token is required');
    }

    const role = String(currentUser?.role || '').toUpperCase();
    const where: any = { token };

    if (role === 'ADMIN') {
      where.adminUserId = currentUser.id;
    } else if (role === 'USER') {
      where.userId = currentUser.id;
    } else {
      throw new BadRequestException('Unsupported role for push token removal');
    }

    const existing = await this.prisma.pushToken.findFirst({
      where,
      select: { id: true },
    });

    if (!existing) {
      return { success: true };
    }

    await this.prisma.pushToken.update({
      where: { id: existing.id },
      data: {
        isActive: false,
        invalidatedAt: new Date(),
      },
    });

    return { success: true };
  }

  async getActiveTokensForUser(userId: string) {
    if (!userId) {
      return [];
    }
    return this.prisma.pushToken.findMany({
      where: {
        userId,
        isActive: true,
      },
      select: {
        id: true,
        token: true,
      },
    });
  }

  async getActiveTokensForBusinessAdmins(businessId: string) {
    if (!businessId) {
      return [];
    }
    return this.prisma.pushToken.findMany({
      where: {
        businessId,
        adminUserId: { not: null },
        isActive: true,
      },
      select: {
        id: true,
        token: true,
      },
    });
  }

  async createUserNotification(
    userId: string | null | undefined,
    title: string,
    message: string,
    type = 'BOOKING',
  ) {
    if (!userId) return;
    await this.prisma.notification.create({
      data: { userId, title, message, type },
    });
  }

  async createBusinessNotification(
    businessId: string | null | undefined,
    title: string,
    message: string,
    type = 'BOOKING',
  ) {
    if (!businessId) return;
    await this.prisma.notification.create({
      data: { adminId: businessId, title, message, type },
    });
  }
}
