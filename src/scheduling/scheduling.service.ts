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
import { UpdateScheduleExceptionDto } from 'src/dto/schedule/update-exception.dto';
import {
  CreateTimeOffDto,
  TimeOffApprovalStatusDto,
} from 'src/dto/schedule/create-time-off.dto';
import { UpdateTimeOffDto } from 'src/dto/schedule/update-time-off.dto';
import { QueryTimeOffDto } from 'src/dto/schedule/query-time-off.dto';
import { CreateTimeReservationDto } from 'src/dto/schedule/create-time-reservation.dto';
import { UpdateTimeReservationDto } from 'src/dto/schedule/update-time-reservation.dto';
import { QueryTimeReservationDto } from 'src/dto/schedule/query-time-reservation.dto';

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

    const created = await this.prisma.scheduleException.create({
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
    return this.normalizeStoredException(created);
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

    const withScope = exceptions.map((exception) =>
      this.normalizeStoredException(exception),
    );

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
      const deleted = await this.prisma.scheduleException.delete({ where: { id } });
      return {
        ...this.normalizeStoredException(deleted),
        message: 'Exception deleted successfully',
      };
    }

    const removed = await this.deleteBusinessWideException(id, currentUser);
    if (removed) {
      return removed;
    }

    throw new NotFoundException('Exception not found');
  }

  async updateException(
    id: string,
    dto: UpdateScheduleExceptionDto,
    currentUser: any,
  ) {
    const existing = await this.prisma.scheduleException.findUnique({
      where: { id },
    });

    if (existing) {
      await this.validateOwnership(
        existing.resourceId,
        existing.branchId,
        currentUser,
      );

      let resourceId = existing.resourceId;
      let branchId = existing.branchId;

      if (dto.resourceId) {
        const inferredBranchId = await this.getBranchIdFromResource(
          dto.resourceId,
          currentUser,
        );
        resourceId = dto.resourceId;
        branchId = null;
        await this.validateOwnership(resourceId, inferredBranchId, currentUser);
      } else if (dto.branchId) {
        resourceId = null;
        branchId = dto.branchId;
        await this.validateOwnership(null, branchId, currentUser);
      }

      const updated = await this.prisma.scheduleException.update({
        where: { id },
        data: {
          date: dto.date ? new Date(dto.date) : undefined,
          startTime: dto.startTime,
          endTime: dto.endTime,
          reason: dto.reason,
          isAvailable: dto.isAvailable,
          resourceId,
          branchId,
        },
      });

      return this.normalizeStoredException(updated);
    }

    const businessWideUpdated = await this.updateBusinessWideException(
      id,
      dto,
      currentUser,
    );
    if (businessWideUpdated) {
      return businessWideUpdated;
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

    return this.normalizeBusinessWideException(record);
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

    return exceptions.map((item: any) =>
      this.normalizeBusinessWideException(item),
    );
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
      ...this.normalizeBusinessWideException(removed),
      message: 'Business-wide exception deleted successfully',
    };
  }

  private async updateBusinessWideException(
    id: string,
    dto: UpdateScheduleExceptionDto,
    currentUser: any,
  ) {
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

    const existing = current[index];
    const updated = {
      ...existing,
      date: dto.date
        ? new Date(dto.date).toISOString()
        : existing.date || new Date().toISOString(),
      startTime:
        dto.startTime !== undefined ? dto.startTime : existing.startTime || null,
      endTime: dto.endTime !== undefined ? dto.endTime : existing.endTime || null,
      reason: dto.reason !== undefined ? dto.reason : existing.reason || null,
      isAvailable:
        dto.isAvailable !== undefined
          ? dto.isAvailable
          : existing.isAvailable ?? false,
      scope: 'BUSINESS',
      updatedAt: new Date().toISOString(),
    };

    current[index] = updated;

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

    return this.normalizeBusinessWideException(updated);
  }

  async createTimeOff(dto: CreateTimeOffDto, currentUser: any) {
    const businessId = await this.getAdminBusinessId(currentUser);
    const staff = await this.prisma.resource.findFirst({
      where: {
        id: dto.staffId,
        type: 'STAFF',
        branch: { businessId },
      },
      select: { id: true, branchId: true },
    });
    if (!staff) {
      throw new NotFoundException('Staff not found or does not belong to your business');
    }

    const branchId = dto.branchId || staff.branchId;
    await this.validateOwnership(staff.id, branchId, currentUser);

    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);
    if (!(startTime < endTime)) {
      throw new BadRequestException('startTime must be before endTime');
    }

    if (dto.rejectOverlaps !== false) {
      const overlaps = await this.prisma.staffTimeOff.count({
        where: {
          staffId: staff.id,
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
      });
      if (overlaps > 0) {
        throw new BadRequestException('Overlapping time-off entry already exists');
      }
    }

    return this.prisma.staffTimeOff.create({
      data: {
        businessId,
        branchId,
        staffId: staff.id,
        startTime,
        endTime,
        allDay: dto.allDay ?? false,
        reason: dto.reason,
        note: dto.note,
        approvalStatus: dto.approvalStatus || TimeOffApprovalStatusDto.PENDING,
      },
    });
  }

  async getTimeOff(query: QueryTimeOffDto, currentUser: any) {
    const businessId = await this.getAdminBusinessId(currentUser);

    const where: any = { businessId };
    if (query.branchId) {
      where.branchId = query.branchId;
      await this.validateOwnership(null, query.branchId, currentUser);
    }
    if (query.staffId) {
      where.staffId = query.staffId;
      await this.validateOwnership(query.staffId, null, currentUser);
    }

    const fromDate = query.fromDate ? new Date(query.fromDate) : null;
    const toDate = query.toDate ? new Date(query.toDate) : null;
    if (fromDate || toDate) {
      where.AND = [
        fromDate ? { endTime: { gte: fromDate } } : {},
        toDate ? { startTime: { lte: toDate } } : {},
      ];
    }

    return this.prisma.staffTimeOff.findMany({
      where,
      include: {
        staff: { select: { id: true, name: true, branchId: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: [{ startTime: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async updateTimeOff(id: string, dto: UpdateTimeOffDto, currentUser: any) {
    const existing = await this.prisma.staffTimeOff.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Time-off entry not found');
    }

    await this.validateOwnership(existing.staffId, existing.branchId, currentUser);

    const startTime = dto.startTime ? new Date(dto.startTime) : existing.startTime;
    const endTime = dto.endTime ? new Date(dto.endTime) : existing.endTime;
    if (!(startTime < endTime)) {
      throw new BadRequestException('startTime must be before endTime');
    }

    if (dto.rejectOverlaps !== false) {
      const overlaps = await this.prisma.staffTimeOff.count({
        where: {
          id: { not: existing.id },
          staffId: existing.staffId,
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
      });
      if (overlaps > 0) {
        throw new BadRequestException('Overlapping time-off entry already exists');
      }
    }

    return this.prisma.staffTimeOff.update({
      where: { id },
      data: {
        startTime,
        endTime,
        allDay: dto.allDay,
        reason: dto.reason,
        note: dto.note,
        approvalStatus: dto.approvalStatus,
      },
    });
  }

  async deleteTimeOff(id: string, currentUser: any) {
    const existing = await this.prisma.staffTimeOff.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Time-off entry not found');
    }
    await this.validateOwnership(existing.staffId, existing.branchId, currentUser);
    return this.prisma.staffTimeOff.delete({ where: { id } });
  }

  async createTimeReservation(dto: CreateTimeReservationDto, currentUser: any) {
    const businessId = await this.getAdminBusinessId(currentUser);
    await this.validateOwnership(null, dto.branchId, currentUser);

    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);
    if (!(startTime < endTime)) {
      throw new BadRequestException('startTime must be before endTime');
    }

    const staffIds = [...new Set((dto.staffIds || []).filter(Boolean))];
    const roomIds = [...new Set((dto.roomIds || []).filter(Boolean))];

    await this.ensureResourcesBelongToBranch(dto.branchId, staffIds, 'STAFF', currentUser);
    await this.ensureResourcesBelongToBranch(dto.branchId, roomIds, 'ASSET', currentUser, 'ROOM');

    if (dto.rejectOverlaps !== false) {
      await this.ensureNoReservationOverlap({
        branchId: dto.branchId,
        startTime,
        endTime,
        staffIds,
        roomIds,
      });
    }

    return this.prisma.timeReservation.create({
      data: {
        businessId,
        branchId: dto.branchId,
        startTime,
        endTime,
        staffIds,
        roomIds,
        reason: dto.reason,
        note: dto.note,
        rejectOverlaps: dto.rejectOverlaps ?? true,
        createdByAdminId: currentUser.id,
      },
    });
  }

  async getTimeReservations(query: QueryTimeReservationDto, currentUser: any) {
    const businessId = await this.getAdminBusinessId(currentUser);
    const where: any = { businessId };

    if (query.branchId) {
      where.branchId = query.branchId;
      await this.validateOwnership(null, query.branchId, currentUser);
    }

    const fromDate = query.fromDate ? new Date(query.fromDate) : null;
    const toDate = query.toDate ? new Date(query.toDate) : null;
    if (fromDate || toDate) {
      where.AND = [
        fromDate ? { endTime: { gte: fromDate } } : {},
        toDate ? { startTime: { lte: toDate } } : {},
      ];
    }

    return this.prisma.timeReservation.findMany({
      where,
      include: {
        branch: { select: { id: true, name: true } },
        createdByAdmin: { select: { id: true, name: true, email: true } },
      },
      orderBy: [{ startTime: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async updateTimeReservation(
    id: string,
    dto: UpdateTimeReservationDto,
    currentUser: any,
  ) {
    const existing = await this.prisma.timeReservation.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Reservation entry not found');
    }

    const branchId = dto.branchId || existing.branchId;
    await this.validateOwnership(null, branchId, currentUser);

    const startTime = dto.startTime ? new Date(dto.startTime) : existing.startTime;
    const endTime = dto.endTime ? new Date(dto.endTime) : existing.endTime;
    if (!(startTime < endTime)) {
      throw new BadRequestException('startTime must be before endTime');
    }

    const staffIds =
      dto.staffIds !== undefined
        ? [...new Set((dto.staffIds || []).filter(Boolean))]
        : existing.staffIds;
    const roomIds =
      dto.roomIds !== undefined
        ? [...new Set((dto.roomIds || []).filter(Boolean))]
        : existing.roomIds;

    await this.ensureResourcesBelongToBranch(branchId, staffIds, 'STAFF', currentUser);
    await this.ensureResourcesBelongToBranch(branchId, roomIds, 'ASSET', currentUser, 'ROOM');

    const rejectOverlaps =
      dto.rejectOverlaps !== undefined ? dto.rejectOverlaps : existing.rejectOverlaps;
    if (rejectOverlaps) {
      await this.ensureNoReservationOverlap({
        branchId,
        startTime,
        endTime,
        staffIds,
        roomIds,
        excludeId: existing.id,
      });
    }

    return this.prisma.timeReservation.update({
      where: { id },
      data: {
        branchId,
        startTime,
        endTime,
        staffIds,
        roomIds,
        reason: dto.reason,
        note: dto.note,
        rejectOverlaps,
      },
    });
  }

  async deleteTimeReservation(id: string, currentUser: any) {
    const existing = await this.prisma.timeReservation.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Reservation entry not found');
    }
    await this.validateOwnership(null, existing.branchId, currentUser);
    return this.prisma.timeReservation.delete({ where: { id } });
  }

  private normalizeStoredException(exception: any) {
    return {
      ...exception,
      scope: exception.resourceId ? 'RESOURCE' : 'BRANCH',
      precedence: exception.resourceId ? 3 : 2,
    };
  }

  private normalizeBusinessWideException(item: any) {
    return {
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
      precedence: 1,
      source: 'calendarSettings',
    };
  }

  private async ensureResourcesBelongToBranch(
    branchId: string,
    resourceIds: string[],
    type: 'STAFF' | 'ASSET',
    currentUser: any,
    subType?: 'ROOM' | 'EQUIPMENT',
  ) {
    if (!resourceIds || resourceIds.length === 0) return;

    await this.validateOwnership(null, branchId, currentUser);

    const resources = await this.prisma.resource.findMany({
      where: {
        id: { in: resourceIds },
        branchId,
        type: type as any,
        ...(subType ? { subType: subType as any } : {}),
      },
      select: { id: true },
    });
    if (resources.length !== resourceIds.length) {
      throw new BadRequestException(
        `Some ${type.toLowerCase()} resources are invalid for this branch`,
      );
    }
  }

  private async ensureNoReservationOverlap(params: {
    branchId: string;
    startTime: Date;
    endTime: Date;
    staffIds: string[];
    roomIds: string[];
    excludeId?: string;
  }) {
    const existing = await this.prisma.timeReservation.findMany({
      where: {
        branchId: params.branchId,
        ...(params.excludeId ? { id: { not: params.excludeId } } : {}),
        startTime: { lt: params.endTime },
        endTime: { gt: params.startTime },
      },
      select: {
        id: true,
        staffIds: true,
        roomIds: true,
      },
    });

    const hasOverlap = existing.some((item) => {
      const staffConflict =
        params.staffIds.length > 0 &&
        item.staffIds.some((id) => params.staffIds.includes(id));
      const roomConflict =
        params.roomIds.length > 0 &&
        item.roomIds.some((id) => params.roomIds.includes(id));
      return staffConflict || roomConflict;
    });

    if (hasOverlap) {
      throw new BadRequestException(
        'Overlapping reservation exists for one or more selected staff/rooms',
      );
    }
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
