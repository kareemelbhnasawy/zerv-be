import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateScheduleDto } from 'src/dto/schedule/create-schedule.dto';
import { CreateBreakDto } from 'src/dto/schedule/create-break.dto';
import { CreateScheduleExceptionDto } from 'src/dto/schedule/create-exception.dto';
import { UpdateScheduleDto } from 'src/dto/schedule/update-schedule.dto';

@Injectable()
export class SchedulingService {
  constructor(private prisma: PrismaService) {}

  async createSchedule(dto: CreateScheduleDto, currentUser: any) {
    if (!dto.resourceId && !dto.branchId) {
      throw new BadRequestException(
        'Either resourceId or branchId must be provided',
      );
    }
    const branchId = dto.resourceId
      ? await this.getBranchIdFromResource(dto.resourceId, currentUser)
      : dto.branchId;

    await this.validateOwnership(dto.resourceId, branchId, currentUser);

    return this.prisma.schedule.create({
      data: {
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        resourceId: dto.resourceId,
        branchId: dto.resourceId ? null : branchId,
      },
    });
  }

  async getSchedules(resourceId?: string, branchId?: string) {
    return this.prisma.schedule.findMany({
      where: {
        resourceId: resourceId || undefined,
        branchId: branchId || undefined,
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async deleteSchedule(id: string, currentUser: any) {
    const schedule = await this.prisma.schedule.findUnique({ where: { id } });
    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }
    await this.validateOwnership(
      schedule.resourceId,
      schedule.branchId,
      currentUser,
    );
    return this.prisma.schedule.delete({ where: { id } });
  }

  async updateSchedule(id: string, dto: UpdateScheduleDto, currentUser: any) {
    const schedule = await this.prisma.schedule.findUnique({ where: { id } });
    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }
    await this.validateOwnership(
      schedule.resourceId,
      schedule.branchId,
      currentUser,
    );

    const updateData: any = {};
    if (dto.dayOfWeek !== undefined) updateData.dayOfWeek = dto.dayOfWeek;
    if (dto.startTime !== undefined) updateData.startTime = dto.startTime;
    if (dto.endTime !== undefined) updateData.endTime = dto.endTime;

    return this.prisma.schedule.update({
      where: { id },
      data: updateData,
    });
  }

  async createBreak(dto: CreateBreakDto, currentUser: any) {
    if (!dto.resourceId && !dto.branchId) {
      throw new BadRequestException(
        'Either resourceId or branchId must be provided',
      );
    }

    const branchId = dto.resourceId
      ? await this.getBranchIdFromResource(dto.resourceId, currentUser)
      : dto.branchId;

    await this.validateOwnership(dto.resourceId, branchId, currentUser);

    return this.prisma.break.create({
      data: {
        name: dto.name,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        resourceId: dto.resourceId,
        branchId: dto.resourceId ? null : branchId,
      },
    });
  }

  async getBreaks(resourceId?: string, branchId?: string) {
    return this.prisma.break.findMany({
      where: {
        resourceId: resourceId || undefined,
        branchId: branchId || undefined,
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async deleteBreak(id: string, currentUser: any) {
    const breakItem = await this.prisma.break.findUnique({ where: { id } });
    if (!breakItem) {
      throw new NotFoundException('Break not found');
    }
    await this.validateOwnership(
      breakItem.resourceId,
      breakItem.branchId,
      currentUser,
    );
    return this.prisma.break.delete({ where: { id } });
  }

  async createException(dto: CreateScheduleExceptionDto, currentUser: any) {
    if (!dto.resourceId && !dto.branchId) {
      return this.createBusinessWideException(dto, currentUser);
    }

    const branchId = dto.resourceId
      ? await this.getBranchIdFromResource(dto.resourceId, currentUser)
      : dto.branchId;

    await this.validateOwnership(dto.resourceId, branchId, currentUser);

    return this.prisma.scheduleException.create({
      data: {
        date: new Date(dto.date),
        startTime: dto.startTime,
        endTime: dto.endTime,
        reason: dto.reason,
        isAvailable: dto.isAvailable ?? false,
        resourceId: dto.resourceId,
        branchId: dto.resourceId ? null : branchId,
      },
    });
  }

  async getExceptions(
    resourceId?: string,
    branchId?: string,
    currentUser?: any,
    options?: { includeBusinessWide?: boolean },
  ) {
    const exceptions = await this.prisma.scheduleException.findMany({
      where: {
        resourceId: resourceId || undefined,
        branchId: branchId || undefined,
      },
      orderBy: { date: 'asc' },
    });

    const withScope = exceptions.map((exception) => ({
      ...exception,
      scope: exception.resourceId ? 'RESOURCE' : 'BRANCH',
    }));

    if (options?.includeBusinessWide === false || !currentUser) {
      return withScope;
    }

    const businessWide = await this.getBusinessWideExceptions(currentUser);
    return [...withScope, ...businessWide].sort(
      (a, b) =>
        new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
  }

  async deleteException(id: string, currentUser: any) {
    const exception = await this.prisma.scheduleException.findUnique({
      where: { id },
    });

    if (exception) {
      await this.validateOwnership(
        exception.resourceId,
        exception.branchId,
        currentUser,
      );
      return this.prisma.scheduleException.delete({ where: { id } });
    }

    const removed = await this.deleteBusinessWideException(id, currentUser);
    if (removed) {
      return removed;
    }

    throw new NotFoundException('Exception not found');
  }

  private async createBusinessWideException(
    dto: CreateScheduleExceptionDto,
    currentUser: any,
  ) {
    const businessId = await this.getAdminBusinessId(currentUser);
    const settings = await this.prisma.businessSettings.findUnique({
      where: { businessId },
    });
    const calendarSettings = (settings?.calendarSettings as any) || {};
    const existing = Array.isArray(calendarSettings.businessWideExceptions)
      ? calendarSettings.businessWideExceptions
      : [];

    const now = new Date().toISOString();
    const record = {
      id: `bwe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      date: new Date(dto.date).toISOString(),
      startTime: dto.startTime || null,
      endTime: dto.endTime || null,
      reason: dto.reason || null,
      isAvailable: dto.isAvailable ?? false,
      scope: 'BUSINESS',
      createdAt: now,
      updatedAt: now,
    };

    const nextCalendarSettings = {
      ...calendarSettings,
      businessWideExceptions: [...existing, record],
    };

    await this.prisma.businessSettings.upsert({
      where: { businessId },
      update: {
        calendarSettings: nextCalendarSettings,
      },
      create: {
        businessId,
        calendarSettings: nextCalendarSettings,
      },
    });

    return record;
  }

  private async getBusinessWideExceptions(currentUser: any) {
    const businessId = await this.getAdminBusinessId(currentUser);
    const settings = await this.prisma.businessSettings.findUnique({
      where: { businessId },
      select: { calendarSettings: true },
    });

    const calendarSettings = (settings?.calendarSettings as any) || {};
    const exceptions = Array.isArray(calendarSettings.businessWideExceptions)
      ? calendarSettings.businessWideExceptions
      : [];

    return exceptions.map((item: any) => ({
      id: item.id,
      date: new Date(item.date),
      startTime: item.startTime || null,
      endTime: item.endTime || null,
      reason: item.reason || null,
      isAvailable: item.isAvailable ?? false,
      resourceId: null,
      branchId: null,
      createdAt: item.createdAt ? new Date(item.createdAt) : null,
      updatedAt: item.updatedAt ? new Date(item.updatedAt) : null,
      scope: 'BUSINESS',
      source: 'calendarSettings',
    }));
  }

  private async deleteBusinessWideException(id: string, currentUser: any) {
    const businessId = await this.getAdminBusinessId(currentUser);
    const settings = await this.prisma.businessSettings.findUnique({
      where: { businessId },
      select: { calendarSettings: true },
    });

    const calendarSettings = (settings?.calendarSettings as any) || {};
    const current = Array.isArray(calendarSettings.businessWideExceptions)
      ? calendarSettings.businessWideExceptions
      : [];

    const index = current.findIndex((item: any) => item.id === id);
    if (index === -1) {
      return null;
    }

    const [removed] = current.splice(index, 1);
    await this.prisma.businessSettings.upsert({
      where: { businessId },
      update: {
        calendarSettings: {
          ...calendarSettings,
          businessWideExceptions: current,
        },
      },
      create: {
        businessId,
        calendarSettings: {
          ...calendarSettings,
          businessWideExceptions: current,
        },
      },
    });

    return {
      ...removed,
      message: 'Business-wide exception deleted successfully',
      scope: 'BUSINESS',
    };
  }

  private async getAdminBusinessId(currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
      select: { businessId: true },
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    return admin.businessId;
  }

  private async getBranchIdFromResource(
    resourceId: string,
    currentUser: any,
  ): Promise<string> {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const resource = await this.prisma.resource.findFirst({
      where: {
        id: resourceId,
        branch: { businessId: admin.businessId },
      },
    });

    if (!resource) {
      throw new NotFoundException(
        'Resource not found or does not belong to your business',
      );
    }

    return resource.branchId;
  }

  private async validateOwnership(
    resourceId: string | null,
    branchId: string | null,
    currentUser: any,
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    if (resourceId) {
      const resource = await this.prisma.resource.findFirst({
        where: {
          id: resourceId,
          branch: { businessId: admin.businessId },
        },
      });
      if (!resource) {
        throw new NotFoundException(
          'Resource not found or does not belong to your business',
        );
      }
    }

    if (branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: branchId, businessId: admin.businessId },
      });
      if (!branch) {
        throw new NotFoundException(
          'Branch not found or does not belong to your business',
        );
      }
    }
  }
}
