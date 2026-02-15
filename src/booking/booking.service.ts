import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from 'src/dto/booking/create-booking.dto';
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

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resources: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    let resources = await this.prisma.resource.findMany({
      where: {
        id: resourceId || undefined,
        branchId,
        services: { some: { id: serviceId } },
      },
      include: {
        schedules: { where: { dayOfWeek } },
        breaks: { where: { dayOfWeek } },
        exceptions: {
          where: {
            date: {
              gte: new Date(targetDate.setHours(0, 0, 0, 0)),
              lt: new Date(targetDate.setHours(23, 59, 59, 999)),
            },
          },
        },
        bookings: {
          where: {
            startTime: {
              gte: new Date(date + 'T00:00:00.000Z'),
              lt: new Date(date + 'T23:59:59.999Z'),
            },
            status: { notIn: ['CANCELLED'] },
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
        schedules: { where: { dayOfWeek } },
        breaks: { where: { dayOfWeek } },
        exceptions: {
          where: {
            date: {
              gte: new Date(date + 'T00:00:00.000Z'),
              lt: new Date(date + 'T23:59:59.999Z'),
            },
          },
        },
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

        if (!overlapsBreak && !overlapsException && !overlapsBooking) {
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
          status: { notIn: ['CANCELLED'] },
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
      },
      include: {
        service: true,
        branch: true,
        resource: true,
      },
    });
  }

  async getUserBookings(userId: string) {
    return this.prisma.booking.findMany({
      where: { userId },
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

  async getBusinessBookings(currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    return this.prisma.booking.findMany({
      where: {
        branch: { businessId: admin.businessId },
      },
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
      orderBy: { startTime: 'desc' },
    });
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
}
