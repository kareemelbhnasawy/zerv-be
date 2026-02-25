import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WaitlistStatus } from '@prisma/client';
import { JoinWaitlistDto } from 'src/dto/waitlist/join-waitlist.dto';
import { LeaveWaitlistDto } from 'src/dto/waitlist/leave-waitlist.dto';
import { NotifyWaitlistDto } from 'src/dto/waitlist/notify-waitlist.dto';
import { GetWaitlistQueryDto } from 'src/dto/waitlist/get-waitlist-query.dto';

@Injectable()
export class WaitlistService {
  constructor(private prisma: PrismaService) {}

  private toValidDate(value: string, field: string): Date {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(`${field} must be a valid datetime`);
    }
    return date;
  }

  private toStatus(value?: string): WaitlistStatus | undefined {
    if (!value) return undefined;
    const upper = String(value).toUpperCase();
    if ((Object.values(WaitlistStatus) as string[]).includes(upper)) {
      return upper as WaitlistStatus;
    }
    throw new BadRequestException(
      'Invalid waitlist status. Supported values: active, notified, left, expired, booked',
    );
  }

  private async getAdminBusinessId(currentUser: any): Promise<string> {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
      select: { businessId: true },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }
    return admin.businessId;
  }

  private async createUserNotification(
    userId: string | null | undefined,
    title: string,
    message: string,
    businessId?: string,
  ) {
    if (userId) {
      await this.prisma.notification.create({
        data: {
          userId,
          title,
          message,
          type: 'WAITLIST',
        },
      });
      return;
    }

    if (businessId) {
      await this.prisma.notification.create({
        data: {
          adminId: businessId,
          title,
          message,
          type: 'WAITLIST',
        },
      });
    }
  }

  async join(dto: JoinWaitlistDto) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: dto.branchId },
      select: { id: true, businessId: true, name: true },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    const service = await this.prisma.service.findFirst({
      where: { id: dto.serviceId, businessId: branch.businessId },
      include: {
        branches: { select: { id: true } },
      },
    });
    if (!service) {
      throw new NotFoundException('Service not found for this branch/business');
    }
    const serviceInBranch = service.branches.some((item) => item.id === dto.branchId);
    if (service.branches.length > 0 && !serviceInBranch) {
      throw new BadRequestException('Service is not linked to the selected branch');
    }

    if (dto.resourceId) {
      const resource = await this.prisma.resource.findFirst({
        where: { id: dto.resourceId, branchId: dto.branchId },
        select: { id: true },
      });
      if (!resource) {
        throw new NotFoundException('Resource not found in selected branch');
      }
    }

    let slotStart = this.toValidDate(dto.slotStart, 'slotStart');
    let slotEnd = dto.slotEnd ? this.toValidDate(dto.slotEnd, 'slotEnd') : null;

    if (dto.sessionId) {
      const session = await this.prisma.session.findUnique({
        where: { id: dto.sessionId },
        include: { resource: { select: { branchId: true } } },
      });
      if (!session) {
        throw new NotFoundException('Session not found');
      }
      if (session.resource.branchId !== dto.branchId) {
        throw new BadRequestException(
          'Session does not belong to the selected branch',
        );
      }
      if (session.serviceId && session.serviceId !== dto.serviceId) {
        throw new BadRequestException(
          'Session is linked to a different service',
        );
      }
      if (!dto.slotEnd) {
        const baseDate = slotStart.toISOString().split('T')[0];
        slotStart = new Date(`${baseDate}T${session.startTime}:00.000Z`);
        slotEnd = new Date(`${baseDate}T${session.endTime}:00.000Z`);
      }
    }

    if (!slotEnd) {
      slotEnd = new Date(slotStart.getTime() + service.duration * 60 * 1000);
    }
    if (slotEnd.getTime() <= slotStart.getTime()) {
      throw new BadRequestException('slotEnd must be after slotStart');
    }

    let customerName = dto.customerName || null;
    let customerEmail = dto.customerEmail || null;
    let customerPhone = dto.customerPhone || null;

    if (dto.userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: dto.userId },
        select: { firstName: true, lastName: true, email: true, mobile: true },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }
      customerName =
        customerName || `${user.firstName || ''} ${user.lastName || ''}`.trim();
      customerEmail = customerEmail || user.email || null;
      customerPhone = customerPhone || user.mobile || null;
    }

    if (!dto.userId && !customerEmail && !customerPhone) {
      throw new BadRequestException(
        'customerEmail or customerPhone is required for waitlist join',
      );
    }

    const contactFilters: any[] = [];
    if (dto.userId) {
      contactFilters.push({ userId: dto.userId });
    }
    if (customerEmail) {
      contactFilters.push({ customerEmail });
    }
    if (customerPhone) {
      contactFilters.push({ customerPhone });
    }

    if (contactFilters.length > 0) {
      const existing = await this.prisma.waitlistEntry.findFirst({
        where: {
          businessId: branch.businessId,
          branchId: dto.branchId,
          serviceId: dto.serviceId,
          slotStart,
          status: { in: [WaitlistStatus.ACTIVE, WaitlistStatus.NOTIFIED] },
          OR: contactFilters,
        },
      });
      if (existing) {
        throw new ConflictException('Already on waitlist for this slot');
      }
    }

    return this.prisma.waitlistEntry.create({
      data: {
        businessId: branch.businessId,
        branchId: dto.branchId,
        serviceId: dto.serviceId,
        resourceId: dto.resourceId || null,
        sessionId: dto.sessionId || null,
        userId: dto.userId || null,
        slotStart,
        slotEnd,
        partySize: dto.partySize ?? 1,
        customerName,
        customerEmail,
        customerPhone,
        notes: dto.notes || null,
      },
      include: {
        branch: { select: { id: true, name: true } },
        service: { select: { id: true, name: true } },
        resource: { select: { id: true, name: true } },
        session: { select: { id: true, name: true } },
      },
    });
  }

  async leave(dto: LeaveWaitlistDto) {
    if (!dto.customerEmail && !dto.customerPhone) {
      throw new BadRequestException(
        'customerEmail or customerPhone is required to leave waitlist',
      );
    }

    const entry = await this.prisma.waitlistEntry.findUnique({
      where: { id: dto.entryId },
    });
    if (!entry) {
      throw new NotFoundException('Waitlist entry not found');
    }

    const emailMatches =
      dto.customerEmail &&
      entry.customerEmail &&
      dto.customerEmail.toLowerCase() === entry.customerEmail.toLowerCase();
    const phoneMatches =
      dto.customerPhone &&
      entry.customerPhone &&
      dto.customerPhone.trim() === entry.customerPhone.trim();

    if (!emailMatches && !phoneMatches) {
      throw new BadRequestException('Contact does not match waitlist entry');
    }

    if (entry.status === WaitlistStatus.LEFT) {
      return entry;
    }

    return this.prisma.waitlistEntry.update({
      where: { id: dto.entryId },
      data: {
        status: WaitlistStatus.LEFT,
        removedAt: new Date(),
        leaveReason: dto.reason || null,
      },
    });
  }

  async notify(dto: NotifyWaitlistDto, currentUser: any) {
    const businessId = await this.getAdminBusinessId(currentUser);
    const message =
      dto.message || 'A slot is now available. Please confirm your booking.';

    if (dto.entryId) {
      const entry = await this.prisma.waitlistEntry.findFirst({
        where: { id: dto.entryId, businessId },
      });
      if (!entry) {
        throw new NotFoundException('Waitlist entry not found');
      }
      if (entry.status !== WaitlistStatus.ACTIVE) {
        throw new BadRequestException('Only ACTIVE waitlist entries can be notified');
      }

      const updated = await this.prisma.waitlistEntry.update({
        where: { id: entry.id },
        data: { status: WaitlistStatus.NOTIFIED, notifiedAt: new Date() },
      });
      await this.createUserNotification(
        updated.userId,
        'Waitlist update',
        message,
        businessId,
      );
      return { count: 1, data: [updated] };
    }

    if (!dto.branchId || !dto.serviceId || !dto.slotStart) {
      throw new BadRequestException(
        'For batch notify, branchId, serviceId, and slotStart are required',
      );
    }

    const slotStart = this.toValidDate(dto.slotStart, 'slotStart');

    const branch = await this.prisma.branch.findFirst({
      where: { id: dto.branchId, businessId },
      select: { id: true },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found for your business');
    }

    const entries = await this.prisma.waitlistEntry.findMany({
      where: {
        businessId,
        branchId: dto.branchId,
        serviceId: dto.serviceId,
        resourceId: dto.resourceId || undefined,
        sessionId: dto.sessionId || undefined,
        slotStart,
        status: WaitlistStatus.ACTIVE,
      },
      orderBy: { createdAt: 'asc' },
      take: dto.limit ?? 1,
    });

    if (entries.length === 0) {
      return { count: 0, data: [] };
    }

    const now = new Date();
    const updatedEntries = await this.prisma.$transaction(
      entries.map((entry) =>
        this.prisma.waitlistEntry.update({
          where: { id: entry.id },
          data: { status: WaitlistStatus.NOTIFIED, notifiedAt: now },
        }),
      ),
    );

    for (const entry of updatedEntries) {
      await this.createUserNotification(
        entry.userId,
        'Waitlist update',
        message,
        businessId,
      );
    }

    return {
      count: updatedEntries.length,
      data: updatedEntries,
    };
  }

  async getEntries(currentUser: any, query: GetWaitlistQueryDto) {
    const businessId = await this.getAdminBusinessId(currentUser);
    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const pageSize = Number(query.pageSize) > 0 ? Number(query.pageSize) : 50;

    const where: any = {
      businessId,
      branchId: query.branchId || undefined,
      serviceId: query.serviceId || undefined,
      resourceId: query.resourceId || undefined,
      sessionId: query.sessionId || undefined,
      status: this.toStatus(query.status),
    };

    if (query.slotStart) {
      where.slotStart = this.toValidDate(query.slotStart, 'slotStart');
    } else if (query.date) {
      const start = new Date(`${query.date}T00:00:00.000Z`);
      const end = new Date(`${query.date}T23:59:59.999Z`);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        throw new BadRequestException('date must be in YYYY-MM-DD format');
      }
      where.slotStart = { gte: start, lte: end };
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.waitlistEntry.count({ where }),
      this.prisma.waitlistEntry.findMany({
        where,
        include: {
          service: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
          resource: { select: { id: true, name: true } },
          session: { select: { id: true, name: true } },
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              mobile: true,
            },
          },
        },
        orderBy: [{ slotStart: 'asc' }, { createdAt: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const bySlotMap = new Map<string, any>();
    for (const entry of data) {
      const key = `${entry.slotStart.toISOString()}|${
        entry.slotEnd ? entry.slotEnd.toISOString() : ''
      }`;
      if (!bySlotMap.has(key)) {
        bySlotMap.set(key, {
          slotStart: entry.slotStart,
          slotEnd: entry.slotEnd,
          total: 0,
          activeCount: 0,
          notifiedCount: 0,
          leftCount: 0,
          expiredCount: 0,
          bookedCount: 0,
          entries: [],
        });
      }
      const group = bySlotMap.get(key);
      group.total += 1;
      if (entry.status === WaitlistStatus.ACTIVE) group.activeCount += 1;
      if (entry.status === WaitlistStatus.NOTIFIED) group.notifiedCount += 1;
      if (entry.status === WaitlistStatus.LEFT) group.leftCount += 1;
      if (entry.status === WaitlistStatus.EXPIRED) group.expiredCount += 1;
      if (entry.status === WaitlistStatus.BOOKED) group.bookedCount += 1;
      group.entries.push(entry);
    }

    return {
      data,
      total,
      page,
      pageSize,
      hasNext: page * pageSize < total,
      bySlot: Array.from(bySlotMap.values()),
    };
  }
}
