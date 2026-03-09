import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSessionDto } from 'src/dto/session/create-session.dto';
import { UpdateSessionDto } from 'src/dto/session/update-session.dto';

@Injectable()
export class SessionService {
  constructor(private prisma: PrismaService) {}

  // Type assertion helper for session operations
  private get sessionModel() {
    return (this.prisma as any).session;
  }

  /**
   * Create a new session for a STATIC mode resource
   */
  async create(dto: CreateSessionDto, adminUser: any) {
    // Validate: either date (one-time) OR dayOfWeek (recurring) must be provided, but not both
    if (!dto.date && dto.dayOfWeek === undefined) {
      throw new BadRequestException(
        'Either date (one-time) or dayOfWeek (recurring) must be provided',
      );
    }
    if (dto.date && dto.dayOfWeek !== undefined) {
      throw new BadRequestException(
        'Cannot provide both date and dayOfWeek. Choose one.',
      );
    }

    // Validate resource exists and is STATIC mode
    const resource = await this.prisma.resource.findUnique({
      where: { id: dto.resourceId },
      include: { branch: true },
    });

    if (!resource) {
      throw new NotFoundException('Resource not found');
    }

    // Ensure admin has access to this resource's business
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    if (resource.branch.businessId !== admin.businessId) {
      throw new ForbiddenException('You do not have access to this resource');
    }

    if ((resource as any).bookingMode !== 'STATIC') {
      throw new BadRequestException(
        'Sessions can only be created for STATIC mode resources. This resource is in DYNAMIC mode.',
      );
    }

    // Validate service if provided
    if (dto.serviceId) {
      const service = await this.prisma.service.findFirst({
        where: {
          id: dto.serviceId,
          resources: { some: { id: dto.resourceId } },
        },
      });

      if (!service) {
        throw new BadRequestException(
          'Service not found or not linked to this resource',
        );
      }
    }

    // Check for overlapping sessions
    await this.checkSessionOverlap(dto);

    return this.sessionModel.create({
      data: {
        name: dto.name,
        description: dto.description,
        date: dto.date ? new Date(dto.date) : null,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        maxParticipants: dto.maxParticipants || 1,
        resourceId: dto.resourceId,
        serviceId: dto.serviceId,
        price: dto.price,
        isActive: dto.isActive ?? true,
      },
      include: {
        resource: true,
        service: true,
      },
    });
  }

  /**
   * Find all sessions for a business (admin access)
   */
  async findAll(adminUser: any, resourceId?: string) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminUser.id },
    });

    const whereClause: any = {
      resource: {
        branch: { businessId: admin.businessId },
      },
    };

    if (resourceId) {
      whereClause.resourceId = resourceId;
    }

    return this.sessionModel.findMany({
      where: whereClause,
      include: {
        resource: true,
        service: true,
        bookings: {
          where: { status: { notIn: ['CANCELLED'] } },
          select: { id: true },
        },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { date: 'asc' }, { startTime: 'asc' }],
    });
  }

  async findByDateWithStats(
    date: string,
    adminUser: any,
    filters?: {
      resourceId?: string;
      branchId?: string;
      serviceId?: string;
    },
  ) {
    if (!date) {
      throw new BadRequestException('date is required (YYYY-MM-DD)');
    }

    const targetDate = new Date(date);
    if (Number.isNaN(targetDate.getTime())) {
      throw new BadRequestException('Invalid date format. Use YYYY-MM-DD');
    }
    const dateKey = date.includes('T') ? date.split('T')[0] : date;

    const dayOfWeek = targetDate.getDay();
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const admin = await this.prisma.admin.findUnique({
      where: { id: adminUser.id },
    });

    const whereClause: any = {
      isActive: true,
      resource: {
        branch: {
          businessId: admin.businessId,
          ...(filters?.branchId ? { id: filters.branchId } : {}),
        },
      },
      ...(filters?.resourceId ? { resourceId: filters.resourceId } : {}),
      ...(filters?.serviceId ? { serviceId: filters.serviceId } : {}),
      OR: [
        { dayOfWeek },
        {
          date: {
            gte: startOfDay,
            lte: endOfDay,
          },
        },
      ],
    };

    const sessions = await this.sessionModel.findMany({
      where: whereClause,
      include: {
        resource: true,
        service: true,
        bookings: {
          where: {
            startTime: { gte: startOfDay, lte: endOfDay },
          },
          select: {
            id: true,
            status: true,
          },
        },
      },
      orderBy: [{ startTime: 'asc' }, { name: 'asc' }],
    });

    const staticSessions = sessions.filter((session: any) =>
      this.isStaticModeSessionAtDate(session, dateKey),
    );

    return staticSessions.map((session: any) => {
      const bookings = session.bookings || [];
      const bookedCount = bookings.filter(
        (booking: any) => booking.status !== 'CANCELLED',
      ).length;
      const attendedCount = bookings.filter((booking: any) =>
        ['ATTENDED', 'COMPLETED'].includes(booking.status),
      ).length;
      const noShowCount = bookings.filter(
        (booking: any) => booking.status === 'NO_SHOW',
      ).length;
      const pendingCount = bookings.filter((booking: any) =>
        ['PENDING', 'NEEDS_CONFIRMATION'].includes(booking.status),
      ).length;
      const confirmedCount = bookings.filter(
        (booking: any) => booking.status === 'CONFIRMED',
      ).length;

      return {
        ...session,
        date,
        totalCapacity: session.maxParticipants,
        bookedCount,
        attendedCount,
        noShowCount,
        pendingCount,
        confirmedCount,
        availableSpots: Math.max(session.maxParticipants - bookedCount, 0),
      };
    });
  }

  /**
   * Find a single session by ID
   */
  async findOne(id: string, adminUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminUser.id },
    });

    const session = await this.sessionModel.findFirst({
      where: {
        id,
        resource: {
          branch: { businessId: admin.businessId },
        },
      },
      include: {
        resource: true,
        service: true,
        bookings: {
          where: { status: { notIn: ['CANCELLED'] } },
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    return {
      ...session,
      currentParticipants: session.bookings.length,
      availableSpots: session.maxParticipants - session.bookings.length,
    };
  }

  /**
   * Update a session
   */
  async update(id: string, dto: UpdateSessionDto, adminUser: any) {
    // Verify session exists and admin has access
    const existingSession = await this.findOne(id, adminUser);

    // Validate date/dayOfWeek conflict
    if (dto.date && dto.dayOfWeek !== undefined) {
      throw new BadRequestException(
        'Cannot provide both date and dayOfWeek. Choose one.',
      );
    }

    // If updating schedule, check for overlaps
    if (
      dto.startTime ||
      dto.endTime ||
      dto.date ||
      dto.dayOfWeek !== undefined
    ) {
      await this.checkSessionOverlap(
        {
          ...existingSession,
          ...dto,
        } as CreateSessionDto,
        id,
      );
    }

    return this.sessionModel.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        date: dto.date
          ? new Date(dto.date)
          : dto.date === null
            ? null
            : undefined,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        maxParticipants: dto.maxParticipants,
        serviceId: dto.serviceId,
        price: dto.price,
        isActive: dto.isActive,
      },
      include: {
        resource: true,
        service: true,
      },
    });
  }

  /**
   * Delete a session
   */
  async remove(id: string, adminUser: any) {
    // Verify session exists and admin has access
    await this.findOne(id, adminUser);

    // Check if session has future bookings
    const futureBookings = await this.prisma.booking.count({
      where: {
        sessionId: id,
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        startTime: { gte: new Date() },
      } as any,
    });

    if (futureBookings > 0) {
      throw new BadRequestException(
        `Cannot delete session with ${futureBookings} upcoming booking(s). Cancel the bookings first or mark the session as inactive.`,
      );
    }

    return this.sessionModel.delete({
      where: { id },
    });
  }

  /**
   * Get sessions available for booking (public/user facing)
   */
  async getAvailableSessions(
    resourceId: string,
    date: string,
    serviceId?: string,
  ) {
    const targetDate = new Date(date);
    if (Number.isNaN(targetDate.getTime())) {
      throw new BadRequestException('Invalid date format. Use YYYY-MM-DD');
    }
    const dateKey = date.includes('T') ? date.split('T')[0] : date;
    const dayOfWeek = targetDate.getDay();

    const whereClause: any = {
      resourceId,
      isActive: true,
      OR: [
        { dayOfWeek }, // Recurring session on this day
        {
          date: {
            gte: new Date(date + 'T00:00:00.000Z'),
            lt: new Date(date + 'T23:59:59.999Z'),
          },
        }, // One-time session on this date
      ],
    };

    if (serviceId) {
      whereClause.serviceId = serviceId;
    }

    const sessions = await this.sessionModel.findMany({
      where: whereClause,
      include: {
        resource: true,
        service: true,
        bookings: {
          where: {
            status: { notIn: ['CANCELLED'] },
            startTime: {
              gte: new Date(date + 'T00:00:00.000Z'),
              lt: new Date(date + 'T23:59:59.999Z'),
            },
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    const staticSessions = sessions.filter((session: any) =>
      this.isStaticModeSessionAtDate(session, dateKey),
    );

    return staticSessions.map((session: any) => ({
      ...session,
      currentParticipants: session.bookings.length,
      availableSpots: session.maxParticipants - session.bookings.length,
      isAvailable: session.bookings.length < session.maxParticipants,
    }));
  }

  private isStaticModeSessionAtDate(session: any, dateKey: string): boolean {
    const modeAtSessionTime = this.getEffectiveResourceBookingMode(
      session?.resource,
      this.buildSessionStartDateTime(dateKey, session?.startTime),
    );
    return modeAtSessionTime === 'STATIC';
  }

  private getEffectiveResourceBookingMode(resource: any, at: Date): string {
    const currentMode = String(resource?.bookingMode || 'DYNAMIC').toUpperCase();
    const pendingMode = resource?.pendingBookingMode
      ? String(resource.pendingBookingMode).toUpperCase()
      : null;
    const effectiveDate = resource?.bookingModeEffectiveDate
      ? new Date(resource.bookingModeEffectiveDate)
      : null;

    if (pendingMode && effectiveDate && at >= effectiveDate) {
      return pendingMode;
    }

    return currentMode;
  }

  private buildSessionStartDateTime(dateKey: string, startTime: string): Date {
    if (!startTime || typeof startTime !== 'string') {
      return new Date(`${dateKey}T00:00:00.000Z`);
    }
    return new Date(`${dateKey}T${startTime}:00.000Z`);
  }

  /**
   * Check for overlapping sessions on the same resource
   */
  private async checkSessionOverlap(
    dto: CreateSessionDto,
    excludeSessionId?: string,
  ) {
    const whereClause: any = {
      resourceId: dto.resourceId,
      isActive: true,
      id: excludeSessionId ? { not: excludeSessionId } : undefined,
    };

    // Add date/dayOfWeek filter
    if (dto.date) {
      whereClause.date = new Date(dto.date);
    } else if (dto.dayOfWeek !== undefined) {
      whereClause.dayOfWeek = dto.dayOfWeek;
    }

    const existingSessions = await this.sessionModel.findMany({
      where: whereClause,
    });

    // Check time overlap
    const newStart = this.timeToMinutes(dto.startTime);
    const newEnd = this.timeToMinutes(dto.endTime);

    for (const session of existingSessions) {
      const existingStart = this.timeToMinutes(session.startTime);
      const existingEnd = this.timeToMinutes(session.endTime);

      if (newStart < existingEnd && newEnd > existingStart) {
        throw new BadRequestException(
          `Session overlaps with existing session "${session.name}" (${session.startTime}-${session.endTime})`,
        );
      }
    }
  }

  private timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  }
}
