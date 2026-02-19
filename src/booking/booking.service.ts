import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingStatus } from '@prisma/client';
import { CreateBookingDto } from 'src/dto/booking/create-booking.dto';
import { CreateGuestBookingDto } from 'src/dto/booking/create-guest-booking.dto';
import { CreateAdminBookingDto } from 'src/dto/booking/create-admin-booking.dto';
import { RescheduleBookingDto } from 'src/dto/booking/reschedule-booking.dto';
import { GetAvailabilityDto } from 'src/dto/booking/get-availability.dto';

export interface TimeSlot {
  startTime: string;
  endTime: string;
  resourceId?: string;
  resourceName?: string;
  resourceType?: string;
}

@Injectable()
export class BookingService {
  constructor(private prisma: PrismaService) {}

  async getAvailability(dto: GetAvailabilityDto): Promise<TimeSlot[]> {
    const { serviceId, branchId, date, resourceId } = dto;
    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    // Fetch Service to check constraints (linked resources)
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resources: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    // Prepare filter conditions for nested relations to avoid over-fetching
    const dayFilter = { dayOfWeek };
    const dateFilter = {
      date: {
        gte: new Date(targetDate.setHours(0, 0, 0, 0)),
        lt: new Date(targetDate.setHours(23, 59, 59, 999)),
      },
    };
    const bookingFilter = {
      startTime: {
        gte: new Date(date + 'T00:00:00.000Z'),
        lt: new Date(date + 'T23:59:59.999Z'),
      },
      status: { notIn: [BookingStatus.CANCELLED] },
    };

    // Fetch Resources with Schedules, Bookings, AND Assignments
    const resources = await this.prisma.resource.findMany({
      where: {
        id: resourceId || undefined,
        branchId,
        services: { some: { id: serviceId } },
      },
      include: {
        schedules: { where: dayFilter },
        breaks: { where: dayFilter },
        exceptions: { where: dateFilter },
        bookings: { where: bookingFilter },
        // Include Assignments where Staff is assigned to an Asset for this day
        staffAssignments: {
          where: dayFilter,
          include: {
            asset: {
              include: {
                bookings: { where: bookingFilter },
                schedules: { where: dayFilter },
                breaks: { where: dayFilter },
                exceptions: { where: dateFilter },
                // NEW: Include all assignments for this asset to check other staff usage
                staffAssignments: {
                  where: dayFilter,
                  include: {
                    staff: {
                      include: {
                        bookings: { where: bookingFilter },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (resources.length === 0) {
      throw new NotFoundException(
        'No resources available for this service at this branch',
      );
    }

    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      include: {
        schedules: { where: dayFilter },
        breaks: { where: dayFilter },
        exceptions: { where: dateFilter },
      },
    });

    const allSlots: TimeSlot[] = [];

    for (const resource of resources) {
      const slots = this.calculateSlotsForResource(
        resource,
        branch,
        service.duration,
        dayOfWeek,
        date,
      );
      allSlots.push(...slots);
    }

    if (service.maxConcurrent) {
      return this.filterByServiceCapacity(
        allSlots,
        serviceId,
        branchId,
        date,
        service.maxConcurrent,
      );
    }

    return allSlots;
  }

  private calculateSlotsForResource(
    resource: any,
    branch: any,
    serviceDuration: number,
    dayOfWeek: number,
    date: string,
  ): TimeSlot[] {
    const wholeDayException = resource.exceptions.find(
      (e) => !e.startTime && !e.endTime && !e.isAvailable,
    );
    if (wholeDayException) {
      return [];
    }

    const schedules =
      resource.schedules.length > 0
        ? resource.schedules
        : branch?.schedules || [];

    console.log(
      `[DEBUG] Resource ${resource.name} has ${schedules.length} schedules. Branch fallback: ${!!branch?.schedules?.length}`,
    );

    if (schedules.length === 0) {
      return [];
    }

    const breaks = [...resource.breaks, ...(branch?.breaks || [])];

    const partialExceptions = resource.exceptions.filter(
      (e) => e.startTime && e.endTime,
    );

    const slots: TimeSlot[] = [];
    const slotInterval = resource.slotInterval || 30;
    const slotDuration = resource.slotDuration || serviceDuration;

    for (const schedule of schedules) {
      const workStart = this.timeToMinutes(schedule.startTime);
      const workEnd = this.timeToMinutes(schedule.endTime);

      console.log(
        `[DEBUG] Processing Schedule: ${schedule.startTime}-${schedule.endTime} (${workStart}-${workEnd})`,
      );

      let currentTime = workStart;

      while (currentTime + slotDuration <= workEnd) {
        const slotStart = this.minutesToTime(currentTime);
        const slotEnd = this.minutesToTime(currentTime + slotDuration);

        const overlapsBreak = breaks.some((b) =>
          this.timesOverlap(slotStart, slotEnd, b.startTime, b.endTime),
        );

        const overlapsException = partialExceptions.some(
          (e) =>
            !e.isAvailable &&
            this.timesOverlap(slotStart, slotEnd, e.startTime, e.endTime),
        );

        const overlapsBooking = this.checkBookingOverlap(
          resource,
          date,
          slotStart,
          slotEnd,
        );

        // Dynamic Assignment Check
        // If Staff has an assignment covering this slot, check the Assigned Asset's availability
        let assetConflict = false;
        if (resource.staffAssignments && resource.staffAssignments.length > 0) {
          // Find assignment covering this slot
          const assignment = resource.staffAssignments.find((a) =>
            this.timesOverlap(slotStart, slotEnd, a.startTime, a.endTime),
          );

          if (assignment && assignment.asset) {
            const asset = assignment.asset;

            // 1. Check Asset Bookings (Direct bookings of the room)
            const assetOverlapsBooking = this.checkBookingOverlap(
              asset, // Pass the nested asset object which has bookings included
              date,
              slotStart,
              slotEnd,
            );

            if (assetOverlapsBooking) {
              assetConflict = true;
            }

            // 2. Check Implicit Occupancy (Other staff assigned to this room who are booked)
            if (!assetConflict && asset.staffAssignments) {
              const otherStaffUsingRoom = asset.staffAssignments.filter(
                (sa) =>
                  sa.staffId !== resource.id && // Not me
                  this.timesOverlap(
                    slotStart,
                    slotEnd,
                    sa.startTime,
                    sa.endTime,
                  ), // Overlapping assignment
              );

              for (const sa of otherStaffUsingRoom) {
                if (sa.staff) {
                  const staffIsBooked = this.checkBookingOverlap(
                    sa.staff,
                    date,
                    slotStart,
                    slotEnd,
                  );
                  if (staffIsBooked) {
                    assetConflict = true;
                    // console.log(`[DEBUG] Asset ${asset.name} is occupied by ${sa.staff.name}`);
                    break;
                  }
                }
              }
            }
          }
        }

        if (
          !overlapsBreak &&
          !overlapsException &&
          !overlapsBooking &&
          !assetConflict
        ) {
          slots.push({
            startTime: `${date}T${slotStart}:00.000Z`,
            endTime: `${date}T${slotEnd}:00.000Z`,
            resourceId: resource.id,
            resourceName: resource.name,
            resourceType: resource.type,
          });
        }

        currentTime += slotInterval;
      }
    }

    return slots;
  }

  private checkBookingOverlap(
    resource: any,
    date: string,
    slotStart: string,
    slotEnd: string,
  ): boolean {
    const slotStartFull = new Date(`${date}T${slotStart}:00.000Z`);
    const slotEndFull = new Date(`${date}T${slotEnd}:00.000Z`);

    if (resource.type === 'ASSET') {
      const overlappingBookings = resource.bookings.filter((b) => {
        const bookingStart = new Date(b.startTime);
        const bookingEnd = new Date(b.endTime);
        return bookingStart < slotEndFull && bookingEnd > slotStartFull;
      });
      return overlappingBookings.length >= resource.maxConcurrent;
    }

    return resource.bookings.some((b) => {
      const bookingStart = new Date(b.startTime);
      const bookingEnd = new Date(b.endTime);
      return bookingStart < slotEndFull && bookingEnd > slotStartFull;
    });
  }

  private async filterByServiceCapacity(
    slots: TimeSlot[],
    serviceId: string,
    branchId: string,
    date: string,
    maxConcurrent: number,
  ): Promise<TimeSlot[]> {
    const filteredSlots: TimeSlot[] = [];

    for (const slot of slots) {
      const existingBookings = await this.prisma.booking.count({
        where: {
          serviceId,
          branchId,
          status: { notIn: [BookingStatus.CANCELLED] },
          startTime: { lt: new Date(slot.endTime) },
          endTime: { gt: new Date(slot.startTime) },
        },
      });

      if (existingBookings < maxConcurrent) {
        filteredSlots.push(slot);
      }
    }

    return filteredSlots;
  }

  private timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private minutesToTime(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
  }

  private timesOverlap(
    start1: string,
    end1: string,
    start2: string,
    end2: string,
  ): boolean {
    const s1 = this.timeToMinutes(start1);
    const e1 = this.timeToMinutes(end1);
    const s2 = this.timeToMinutes(start2);
    const e2 = this.timeToMinutes(end2);
    return s1 < e2 && e1 > s2;
  }

  // Helper to distinguish WHY a slot is unavailable
  private async checkAvailabilityDetails(
    serviceId: string,
    branchId: string,
    resourceId: string,
    startTime: Date,
    endTime: Date,
  ): Promise<string> {
    const dateStr = startTime.toISOString().split('T')[0];
    const dayOfWeek = startTime.getDay();
    const timeToMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

    // 1. Check if resource exists and gets schedule
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      include: {
        schedules: { where: { dayOfWeek } },
        breaks: { where: { dayOfWeek } },
        exceptions: {
          where: {
            date: {
              gte: new Date(new Date(dateStr).setHours(0, 0, 0, 0)),
              lt: new Date(new Date(dateStr).setHours(23, 59, 59, 999)),
            },
          },
        },
        bookings: {
          where: {
            startTime: { lt: endTime },
            endTime: { gt: startTime },
            status: { notIn: [BookingStatus.CANCELLED] },
          },
        },
      },
    });

    if (!resource) return 'Resource not found';

    // 2. Check for Booking Collision
    if (resource.bookings.length > 0) {
      if (
        resource.type === 'ASSET' &&
        resource.maxConcurrent &&
        resource.bookings.length < resource.maxConcurrent
      ) {
        // Asset has capacity, so not fully booked
      } else {
        return 'The requested time slot is already booked';
      }
    }

    // 3. Check Schedule Limits
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      include: { schedules: { where: { dayOfWeek } } },
    });

    const schedules =
      resource.schedules.length > 0
        ? resource.schedules
        : branch?.schedules || [];
    if (schedules.length === 0) return 'Resource is not working on this day';

    const startMinutes = timeToMinutes(startTime);
    const endMinutes = timeToMinutes(endTime);

    const withinSchedule = schedules.some((s) => {
      const schedStart = this.timeToMinutes(s.startTime);
      const schedEnd = this.timeToMinutes(s.endTime);
      return startMinutes >= schedStart && endMinutes <= schedEnd;
    });

    if (!withinSchedule)
      return 'The requested time slot is outside business hours';

    return 'The requested time slot is not available (break or other constraint)';
  }

  async createBooking(dto: CreateBookingDto, userId: string) {
    const { serviceId, branchId, resourceId, startTime, notes } = dto;

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    const startDateTime = new Date(startTime);
    const endDateTime = new Date(
      startDateTime.getTime() + service.duration * 60000,
    );

    let assignedResourceId = resourceId;
    if (!assignedResourceId) {
      const availability = await this.getAvailability({
        serviceId,
        branchId,
        date: startDateTime.toISOString().split('T')[0],
      });

      const matchingSlot = availability.find(
        (slot) =>
          new Date(slot.startTime).getTime() === startDateTime.getTime(),
      );

      if (!matchingSlot) {
        throw new BadRequestException(
          'No available resource for the requested time slot',
        );
      }

      assignedResourceId = matchingSlot.resourceId;
    } else {
      const availability = await this.getAvailability({
        serviceId,
        branchId,
        date: startDateTime.toISOString().split('T')[0],
        resourceId,
      });

      const isAvailable = availability.some(
        (slot) =>
          new Date(slot.startTime).getTime() === startDateTime.getTime(),
      );

      if (!isAvailable) {
        throw new BadRequestException(
          'The requested time slot is not available',
        );
      }
    }

    return this.prisma.booking.create({
      data: {
        userId,
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: 'PENDING',
        customerName: dto.customerName,
        customerEmail: dto.customerEmail,
        customerPhone: dto.customerPhone,
      },
      include: {
        service: true,
        branch: true,
        resource: true,
      },
    });
  }

  // --- Guest Booking ---
  async createGuestBooking(dto: CreateGuestBookingDto) {
    const {
      serviceId,
      branchId,
      resourceId,
      startTime,
      notes,
      customerName,
      customerEmail,
      customerPhone,
    } = dto;

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
    });
    if (!service) throw new NotFoundException('Service not found');

    const startDateTime = new Date(startTime);
    const endDateTime = new Date(
      startDateTime.getTime() + service.duration * 60000,
    );

    let assignedResourceId = resourceId;
    if (!assignedResourceId) {
      const availability = await this.getAvailability({
        serviceId,
        branchId,
        date: startDateTime.toISOString().split('T')[0],
      });
      const matchingSlot = availability.find(
        (slot) =>
          new Date(slot.startTime).getTime() === startDateTime.getTime(),
      );
      if (!matchingSlot)
        throw new BadRequestException(
          'No available resource for the requested time slot',
        );
      assignedResourceId = matchingSlot.resourceId;
    } else {
      const availability = await this.getAvailability({
        serviceId,
        branchId,
        date: startDateTime.toISOString().split('T')[0],
        resourceId,
      });
      const isAvailable = availability.some(
        (slot) =>
          new Date(slot.startTime).getTime() === startDateTime.getTime(),
      );
      if (!isAvailable) {
        const reason = await this.checkAvailabilityDetails(
          serviceId,
          branchId,
          resourceId,
          startDateTime,
          endDateTime,
        );
        throw new BadRequestException(reason);
      }
    }

    return this.prisma.booking.create({
      data: {
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: 'PENDING',
        customerName,
        customerEmail,
        customerPhone,
        bookedBy: 'guest',
      },
      include: { service: true, branch: true, resource: true },
    });
  }

  // --- Reschedule Booking ---
  async rescheduleBooking(
    bookingId: string,
    dto: RescheduleBookingDto,
    userId?: string,
    adminUser?: any,
  ) {
    let booking;
    if (adminUser) {
      const admin = await this.prisma.admin.findUnique({
        where: { id: adminUser.id },
      });
      booking = await this.prisma.booking.findFirst({
        where: { id: bookingId, branch: { businessId: admin.businessId } },
        include: { service: true },
      });
    } else {
      booking = await this.prisma.booking.findFirst({
        where: { id: bookingId, userId },
        include: { service: true },
      });
    }

    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status === 'CANCELLED' || booking.status === 'COMPLETED') {
      throw new BadRequestException(
        'Cannot reschedule a cancelled or completed booking',
      );
    }

    const newStart = new Date(dto.startTime);
    const newEnd = new Date(
      newStart.getTime() + booking.service.duration * 60000,
    );
    const newResourceId = dto.resourceId || booking.resourceId;

    // Validate availability
    const availability = await this.getAvailability({
      serviceId: booking.serviceId,
      branchId: booking.branchId,
      date: newStart.toISOString().split('T')[0],
      resourceId: newResourceId || undefined,
    });

    const isAvailable = availability.some(
      (slot) => new Date(slot.startTime).getTime() === newStart.getTime(),
    );
    if (!isAvailable)
      throw new BadRequestException('The requested time slot is not available');

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        startTime: newStart,
        endTime: newEnd,
        resourceId: newResourceId,
      },
      include: { service: true, branch: true, resource: true },
    });
  }

  // --- User Bookings (with optional status filter) ---
  async getUserBookings(userId: string, filters?: { status?: string }) {
    const where: any = { userId };
    if (filters?.status) {
      const statuses = filters.status.split(',').map((s) => s.trim());
      if (statuses.length > 0) {
        where.status = { in: statuses as BookingStatus[] };
      }
    }
    return this.prisma.booking.findMany({
      where,
      include: {
        service: true,
        branch: true,
        resource: true,
      },
      orderBy: { startTime: 'desc' },
    });
  }

  async cancelBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Booking is already cancelled');
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
    });
  }

  async getBusinessBookings(
    currentUser: any,
    filters?: {
      date?: string;
      fromDate?: string;
      toDate?: string;
      staffId?: string;
      status?: string;
      page?: number;
      pageSize?: number;
      sortBy?: string;
      sortOrder?: string;
    },
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const where: any = {
      branch: { businessId: admin.businessId },
    };

    if (filters?.staffId) {
      where.resourceId = filters.staffId;
    }

    if (filters?.status) {
      where.status = filters.status;
    }

    // Date range takes priority over single date
    if (filters?.fromDate && filters?.toDate) {
      const from = new Date(filters.fromDate);
      from.setHours(0, 0, 0, 0);
      const to = new Date(filters.toDate);
      to.setHours(23, 59, 59, 999);
      where.startTime = { gte: from, lte: to };
    } else if (filters?.date) {
      const startOfDay = new Date(filters.date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(filters.date);
      endOfDay.setHours(23, 59, 59, 999);
      where.startTime = { gte: startOfDay, lte: endOfDay };
    }

    // Pagination
    const page = filters?.page || 1;
    const pageSize = filters?.pageSize || 50;
    const sortBy = filters?.sortBy || 'startTime';
    const sortOrder = filters?.sortOrder || 'desc';

    const [data, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        include: {
          service: true,
          branch: true,
          resource: true,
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
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);

    return { data, total, page, pageSize };
  }

  async updateBookingStatus(
    bookingId: string,
    status: string,
    currentUser: any,
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        branch: { businessId: admin.businessId },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: status as any },
    });
  }

  // --- Admin Delete Booking ---
  async deleteBooking(bookingId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        branch: { businessId: admin.businessId },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    await this.prisma.booking.delete({
      where: { id: bookingId },
    });

    return { message: 'Booking deleted successfully' };
  }

  // --- Admin Booking Creation ---
  async createAdminBooking(dto: CreateAdminBookingDto) {
    const {
      serviceId,
      branchId,
      resourceId,
      startTime,
      notes,
      customerName,
      customerEmail,
      customerPhone,
      userId,
      status,
    } = dto;

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
    });
    if (!service) throw new NotFoundException('Service not found');

    const startDateTime = new Date(startTime);
    const endDateTime = new Date(
      startDateTime.getTime() + service.duration * 60000,
    );

    let assignedResourceId = resourceId;
    // Auto-assign if not provided
    if (!assignedResourceId) {
      const availability = await this.getAvailability({
        serviceId,
        branchId,
        date: startDateTime.toISOString().split('T')[0],
      });
      const matchingSlot = availability.find(
        (slot) =>
          new Date(slot.startTime).getTime() === startDateTime.getTime(),
      );
      if (!matchingSlot) {
        throw new BadRequestException(
          'No available resource for the requested time slot',
        );
      }
      assignedResourceId = matchingSlot.resourceId;
    } else {
      // Verify availability for specific resource
      const availability = await this.getAvailability({
        serviceId,
        branchId,
        date: startDateTime.toISOString().split('T')[0],
        resourceId,
      });
      const isAvailable = availability.some(
        (slot) =>
          new Date(slot.startTime).getTime() === startDateTime.getTime(),
      );
      if (!isAvailable) {
        throw new BadRequestException(
          'The requested time slot is not available',
        );
      }
    }

    return this.prisma.booking.create({
      data: {
        userId: userId || undefined,
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: (status as any) || 'CONFIRMED',
        customerName,
        customerEmail,
        customerPhone,
        bookedBy: 'admin',
      },
      include: { service: true, branch: true, resource: true },
    });
  }
}
