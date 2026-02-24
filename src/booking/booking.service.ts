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
import { UpdateBookingDto } from 'src/dto/booking/update-booking.dto';

export interface TimeSlot {
  startTime: string;
  endTime: string;
  resourceId?: string;
  resourceName?: string;
  resourceType?: string;
  // STATIC mode session info
  sessionId?: string;
  sessionName?: string;
  maxParticipants?: number;
  currentParticipants?: number;
  availableSpots?: number;
  price?: number;
}

@Injectable()
export class BookingService {
  constructor(private prisma: PrismaService) {}

  /**
   * Fetch business settings for a given branch.
   * Returns the settings JSON fields or sensible defaults.
   */
  private async getBusinessSettings(branchId: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { businessId: true },
    });
    if (!branch) return null;

    const settings = await this.prisma.businessSettings.findUnique({
      where: { businessId: branch.businessId },
    });

    return {
      bookingPolicies: (settings?.bookingPolicies as any) || {},
      schedulingSettings: (settings?.schedulingSettings as any) || {},
      customerSettings: (settings?.customerSettings as any) || {},
      paymentSettings: (settings?.paymentSettings as any) || {},
      notificationSettings: (settings?.notificationSettings as any) || {},
    };
  }

  /**
   * Validate booking time against business policies (lead time, max advance booking).
   */
  private validateBookingTimePolicy(startDateTime: Date, bookingPolicies: any) {
    const now = new Date();

    // Minimum booking lead time (hours)
    const leadTimeHours = bookingPolicies.bookingLeadTime;
    if (leadTimeHours !== undefined && leadTimeHours > 0) {
      const minBookingTime = new Date(
        now.getTime() + leadTimeHours * 60 * 60 * 1000,
      );
      if (startDateTime < minBookingTime) {
        throw new BadRequestException(
          `Bookings must be made at least ${leadTimeHours} hour(s) in advance`,
        );
      }
    }

    // Maximum advance booking (days)
    const maxAdvanceDays = bookingPolicies.maxAdvanceBooking;
    if (maxAdvanceDays !== undefined && maxAdvanceDays > 0) {
      const maxBookingDate = new Date(
        now.getTime() + maxAdvanceDays * 24 * 60 * 60 * 1000,
      );
      if (startDateTime > maxBookingDate) {
        throw new BadRequestException(
          `Bookings cannot be made more than ${maxAdvanceDays} day(s) in advance`,
        );
      }
    }
  }

  /**
   * Determine initial booking status based on auto-confirmation setting.
   */
  private getInitialBookingStatus(bookingPolicies: any): string {
    if (bookingPolicies.autoConfirmation === true) {
      return 'CONFIRMED';
    }
    return 'PENDING';
  }

  /**
   * Get the effective booking mode for a resource at a specific date.
   * Considers pending transitions - if booking date is on or after
   * the transition effective date, returns the pending mode.
   */
  private getEffectiveBookingModeAtDate(
    resource: any,
    bookingDate: Date,
  ): string {
    const currentMode = resource.bookingMode;
    const pendingMode = resource.pendingBookingMode;
    const effectiveDate = resource.bookingModeEffectiveDate;

    // If there's a pending transition and the booking date is on or after the effective date
    if (pendingMode && effectiveDate && bookingDate >= new Date(effectiveDate)) {
      return pendingMode;
    }

    return currentMode;
  }

  async getAvailability(dto: GetAvailabilityDto): Promise<TimeSlot[]> {
    const { serviceId, branchId, date, resourceId } = dto;
    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    // Fetch Service to check constraints (linked resources) and resource requirements
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resources: true, resourceRequirements: true },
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

    // Fetch Resources with Schedules, Bookings, Assignments, AND Sessions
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
        staffBookings: { where: bookingFilter },
        // Include Sessions for STATIC mode resources
        sessions: {
          where: {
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
          },
          include: {
            bookings: { where: bookingFilter },
          },
        },
        // Include Assignments where Staff is assigned to an Asset for this day
        staffAssignments: {
          where: dayFilter,
          include: {
            asset: {
              include: {
                assetBookings: { where: bookingFilter },
                schedules: { where: dayFilter },
                breaks: { where: dayFilter },
                exceptions: { where: dateFilter },
                // Include all assignments for this asset to check other staff usage
                staffAssignments: {
                  where: dayFilter,
                  include: {
                    staff: {
                      include: {
                        staffBookings: { where: bookingFilter },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    } as any);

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

    // Fetch business settings for buffer time and overbooking
    const settings = await this.getBusinessSettings(branchId);
    const bufferTime =
      settings?.schedulingSettings?.bufferTimeBetweenBookings || 0;
    const allowOverbooking =
      settings?.schedulingSettings?.allowOverbooking || false;
    const overbookingPercentage =
      settings?.schedulingSettings?.overbookingPercentage || 0;

    const allSlots: TimeSlot[] = [];

    for (const resource of resources) {
      // Get effective booking mode considering pending transitions
      const effectiveMode = this.getEffectiveBookingModeAtDate(
        resource as any,
        new Date(date),
      );

      // Check if resource is STATIC or DYNAMIC mode at the booking date
      if (effectiveMode === 'STATIC') {
        // STATIC MODE: Return pre-defined sessions (with overbooking support)
        const sessionSlots = this.getSessionSlotsForResource(
          resource as any,
          date,
          allowOverbooking,
          overbookingPercentage,
        );
        allSlots.push(...sessionSlots);
      } else {
        // DYNAMIC MODE: Generate slots based on schedules with buffer time
        const slots = this.calculateSlotsForResource(
          resource,
          branch,
          service.duration,
          dayOfWeek,
          date,
          bufferTime,
        );
        allSlots.push(...slots);
      }
    }

    // Filter by service-level resource requirements (e.g., requires ROOM)
    let filteredSlots = allSlots;
    if ((service as any).resourceRequirements?.length > 0) {
      filteredSlots = await this.filterByResourceRequirements(
        allSlots,
        (service as any).resourceRequirements,
        branchId,
        date,
      );
    }

    if (service.maxConcurrent) {
      return this.filterByServiceCapacity(
        filteredSlots,
        serviceId,
        branchId,
        date,
        service.maxConcurrent,
      );
    }

    return filteredSlots;
  }

  /**
   * For STATIC mode resources: Get pre-defined sessions as bookable slots
   */
  private getSessionSlotsForResource(
    resource: any,
    date: string,
    allowOverbooking: boolean = false,
    overbookingPercentage: number = 0,
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];

    if (!resource.sessions || resource.sessions.length === 0) {
      return slots;
    }

    for (const session of resource.sessions) {
      // Check if session has capacity available (with overbooking support)
      const currentBookings = session.bookings?.length || 0;
      const baseCapacity = session.maxParticipants;
      const effectiveCapacity = allowOverbooking
        ? Math.ceil(baseCapacity * (1 + overbookingPercentage / 100))
        : baseCapacity;
      const availableSpots = effectiveCapacity - currentBookings;

      if (availableSpots > 0) {
        slots.push({
          startTime: `${date}T${session.startTime}:00.000Z`,
          endTime: `${date}T${session.endTime}:00.000Z`,
          resourceId: resource.id,
          resourceName: resource.name,
          resourceType: resource.type,
          // Extended info for STATIC sessions
          sessionId: session.id,
          sessionName: session.name,
          maxParticipants: effectiveCapacity,
          currentParticipants: currentBookings,
          availableSpots,
          price: session.price,
        } as any);
      }
    }

    return slots;
  }

  private calculateSlotsForResource(
    resource: any,
    branch: any,
    serviceDuration: number,
    dayOfWeek: number,
    date: string,
    bufferTimeMinutes: number = 0,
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
    // Effective slot spacing accounts for buffer time between bookings
    const effectiveInterval = Math.max(slotInterval, slotDuration + bufferTimeMinutes);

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

        currentTime += effectiveInterval;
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

    // Use staffBookings for staff resources, assetBookings for asset resources
    const bookings = resource.staffBookings || resource.assetBookings || resource.bookings || [];

    if (resource.type === 'ASSET') {
      const overlappingBookings = bookings.filter((b) => {
        const bookingStart = new Date(b.startTime);
        const bookingEnd = new Date(b.endTime);
        return bookingStart < slotEndFull && bookingEnd > slotStartFull;
      });
      return overlappingBookings.length >= resource.maxConcurrent;
    }

    return bookings.some((b) => {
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

  /**
   * Filter slots based on service resource requirements (e.g., requires ROOM or EQUIPMENT)
   * Removes slots where no asset of the required subType is available
   */
  private async filterByResourceRequirements(
    slots: TimeSlot[],
    requirements: Array<{ subType: string; quantity: number }>,
    branchId: string,
    date: string,
  ): Promise<TimeSlot[]> {
    if (!requirements || requirements.length === 0) {
      return slots;
    }

    const filteredSlots: TimeSlot[] = [];

    for (const slot of slots) {
      let slotAvailable = true;

      for (const requirement of requirements) {
        const availableAsset = await this.findAvailableAsset(
          branchId,
          requirement.subType,
          new Date(slot.startTime),
          new Date(slot.endTime),
          requirement.quantity,
        );

        if (!availableAsset) {
          slotAvailable = false;
          break;
        }
      }

      if (slotAvailable) {
        filteredSlots.push(slot);
      }
    }

    return filteredSlots;
  }

  /**
   * Find an available asset of the given subType in the branch for the given time slot
   * Returns the asset if available, null otherwise
   */
  async findAvailableAsset(
    branchId: string,
    subType: string,
    startTime: Date,
    endTime: Date,
    requiredQuantity: number = 1,
  ): Promise<any | null> {
    // Find all assets of this subType in the branch
    const assets = await this.prisma.resource.findMany({
      where: {
        branchId,
        type: 'ASSET',
        subType: subType as any,
        isActive: true,
      },
      include: {
        assetBookings: {
          where: {
            status: { notIn: [BookingStatus.CANCELLED] },
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        },
      },
    });

    // Find an asset with available capacity
    for (const asset of assets) {
      const currentBookings = asset.assetBookings?.length || 0;
      const availableCapacity = asset.maxConcurrent - currentBookings;

      if (availableCapacity >= requiredQuantity) {
        return asset;
      }
    }

    return null;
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
        staffBookings: {
          where: {
            startTime: { lt: endTime },
            endTime: { gt: startTime },
            status: { notIn: [BookingStatus.CANCELLED] },
          },
        },
        assetBookings: {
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
    const bookings = resource.type === 'ASSET' ? resource.assetBookings : resource.staffBookings;
    if (bookings.length > 0) {
      if (
        resource.type === 'ASSET' &&
        resource.maxConcurrent &&
        bookings.length < resource.maxConcurrent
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
    const { serviceId, branchId, resourceId, startTime, notes, sessionId } =
      dto;

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resourceRequirements: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    // Fetch and enforce business settings
    const settings = await this.getBusinessSettings(branchId);
    const bookingPolicies = settings?.bookingPolicies || {};

    const startDateTime = new Date(startTime);

    // Validate booking lead time and max advance booking
    this.validateBookingTimePolicy(startDateTime, bookingPolicies);

    // If sessionId is provided, this is a STATIC mode booking
    if (sessionId) {
      return this.createStaticModeBooking(
        sessionId,
        serviceId,
        branchId,
        startDateTime,
        notes,
        userId,
        dto.customerName,
        dto.customerEmail,
        dto.customerPhone,
        settings,
      );
    }

    // DYNAMIC mode booking (existing logic)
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
      // Check if resource is STATIC mode at the booking time - require sessionId
      const resource = await this.prisma.resource.findUnique({
        where: { id: resourceId },
      });
      
      // Get effective mode considering pending transitions
      const effectiveMode = this.getEffectiveBookingModeAtDate(
        resource as any,
        startDateTime,
      );
      
      if (effectiveMode === 'STATIC') {
        throw new BadRequestException(
          'This resource uses STATIC booking mode. Please select a specific session to book.',
        );
      }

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

    // Auto-assign asset based on service resource requirements
    let assignedAssetId: string | null = null;
    const requirements = (service as any).resourceRequirements || [];
    if (requirements.length > 0) {
      // Find the first requirement and assign an available asset
      for (const requirement of requirements) {
        const availableAsset = await this.findAvailableAsset(
          branchId,
          requirement.subType,
          startDateTime,
          endDateTime,
          requirement.quantity,
        );

        if (!availableAsset) {
          throw new BadRequestException(
            `No available ${requirement.subType} for the requested time slot`,
          );
        }

        // Assign the first matching asset (for now, we support single asset assignment)
        if (!assignedAssetId) {
          assignedAssetId = availableAsset.id;
        }
      }
    }

    const initialStatus = this.getInitialBookingStatus(bookingPolicies);

    return this.prisma.booking.create({
      data: {
        userId,
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        assetId: assignedAssetId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: initialStatus as BookingStatus,
        customerName: dto.customerName,
        customerEmail: dto.customerEmail,
        customerPhone: dto.customerPhone,
      },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
      },
    });
  }

  /**
   * Create a booking for STATIC mode resources (pre-defined sessions)
   */
  private async createStaticModeBooking(
    sessionId: string,
    serviceId: string,
    branchId: string,
    startDateTime: Date,
    notes: string | undefined,
    userId: string,
    customerName?: string,
    customerEmail?: string,
    customerPhone?: string,
    settings?: any,
  ) {
    // Fetch the session with its bookings
    const session = await (this.prisma as any).session.findUnique({
      where: { id: sessionId },
      include: {
        resource: true,
        service: true,
        bookings: {
          where: { status: { notIn: ['CANCELLED'] } },
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (!session.isActive) {
      throw new BadRequestException('This session is no longer available');
    }

    // Validate the session belongs to the correct branch
    if (session.resource.branchId !== branchId) {
      throw new BadRequestException('Session does not belong to this branch');
    }

    // Check capacity (with overbooking support)
    const currentBookings = session.bookings?.length || 0;
    const allowOverbooking =
      settings?.schedulingSettings?.allowOverbooking || false;
    const overbookingPercentage =
      settings?.schedulingSettings?.overbookingPercentage || 0;
    const baseCapacity = session.maxParticipants;
    const effectiveCapacity = allowOverbooking
      ? Math.ceil(baseCapacity * (1 + overbookingPercentage / 100))
      : baseCapacity;

    if (currentBookings >= effectiveCapacity) {
      throw new BadRequestException(
        `This session is fully booked (${currentBookings}/${effectiveCapacity} spots taken)`,
      );
    }

    // Calculate end time from session times
    const dateStr = startDateTime.toISOString().split('T')[0];
    const sessionStartTime = new Date(`${dateStr}T${session.startTime}:00.000Z`);
    const sessionEndTime = new Date(`${dateStr}T${session.endTime}:00.000Z`);

    // Use session's service if not specified, or validate provided service matches
    const finalServiceId = session.serviceId || serviceId;
    const bookingPolicies = settings?.bookingPolicies || {};
    const initialStatus = this.getInitialBookingStatus(bookingPolicies);

    return this.prisma.booking.create({
      data: {
        userId,
        serviceId: finalServiceId,
        branchId,
        resourceId: session.resourceId,
        sessionId: session.id,
        startTime: sessionStartTime,
        endTime: sessionEndTime,
        notes,
        status: initialStatus,
        customerName,
        customerEmail,
        customerPhone,
      } as any,
      include: {
        service: true,
        branch: true,
        resource: true,
        session: true,
      } as any,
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

    // Fetch and enforce business settings
    const settings = await this.getBusinessSettings(branchId);
    const bookingPolicies = settings?.bookingPolicies || {};
    const customerSettings = settings?.customerSettings || {};

    // Check if guest checkout is allowed
    if (customerSettings.guestCheckout === false) {
      throw new BadRequestException(
        'Guest bookings are not allowed. Please create an account to book.',
      );
    }

    // Validate required customer fields
    if (customerSettings.requireEmail && !customerEmail) {
      throw new BadRequestException('Email is required for booking');
    }
    if (customerSettings.requirePhone && !customerPhone) {
      throw new BadRequestException('Phone number is required for booking');
    }

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resourceRequirements: true },
    });
    if (!service) throw new NotFoundException('Service not found');

    const startDateTime = new Date(startTime);

    // Validate booking lead time and max advance booking
    this.validateBookingTimePolicy(startDateTime, bookingPolicies);

    // If sessionId is provided, this is a STATIC mode booking
    if ((dto as any).sessionId) {
      return this.createStaticModeBooking(
        (dto as any).sessionId,
        serviceId,
        branchId,
        startDateTime,
        notes,
        null, // no userId for guest
        customerName,
        customerEmail,
        customerPhone,
        settings,
      );
    }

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
      // Check if resource is STATIC mode at the booking time - require sessionId
      const resource = await this.prisma.resource.findUnique({
        where: { id: resourceId },
      });
      
      // Get effective mode considering pending transitions
      const effectiveMode = this.getEffectiveBookingModeAtDate(
        resource as any,
        startDateTime,
      );
      
      if (effectiveMode === 'STATIC') {
        throw new BadRequestException(
          'This resource uses STATIC booking mode. Please select a specific session to book.',
        );
      }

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

    // Auto-assign asset based on service resource requirements
    let assignedAssetId: string | null = null;
    const requirements = (service as any).resourceRequirements || [];
    if (requirements.length > 0) {
      for (const requirement of requirements) {
        const availableAsset = await this.findAvailableAsset(
          branchId,
          requirement.subType,
          startDateTime,
          endDateTime,
          requirement.quantity,
        );

        if (!availableAsset) {
          throw new BadRequestException(
            `No available ${requirement.subType} for the requested time slot`,
          );
        }

        if (!assignedAssetId) {
          assignedAssetId = availableAsset.id;
        }
      }
    }

    const initialStatus = this.getInitialBookingStatus(bookingPolicies);

    return this.prisma.booking.create({
      data: {
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        assetId: assignedAssetId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: initialStatus as BookingStatus,
        customerName,
        customerEmail,
        customerPhone,
        bookedBy: 'guest',
      },
      include: { service: true, branch: true, resource: true, asset: true },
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
        include: { service: { include: { resourceRequirements: true } } },
      });
    } else {
      booking = await this.prisma.booking.findFirst({
        where: { id: bookingId, userId },
        include: { service: { include: { resourceRequirements: true } } },
      });
    }

    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status === 'CANCELLED' || booking.status === 'COMPLETED') {
      throw new BadRequestException(
        'Cannot reschedule a cancelled or completed booking',
      );
    }

    // Enforce reschedule policy for customer-initiated reschedules (not admin)
    if (userId && !adminUser) {
      const settings = await this.getBusinessSettings(booking.branchId);
      const reschedulePolicy = settings?.bookingPolicies?.reschedulePolicy;

      if (reschedulePolicy) {
        if (reschedulePolicy.enabled === false) {
          throw new BadRequestException(
            'Online rescheduling is not allowed. Please contact the business directly.',
          );
        }

        const deadlineHours = reschedulePolicy.hoursBeforeAppointment;
        if (deadlineHours && deadlineHours > 0) {
          const now = new Date();
          const bookingStart = new Date(booking.startTime);
          const hoursUntilBooking =
            (bookingStart.getTime() - now.getTime()) / (1000 * 60 * 60);

          if (hoursUntilBooking < deadlineHours) {
            throw new BadRequestException(
              `Rescheduling must be done at least ${deadlineHours} hour(s) before the appointment`,
            );
          }
        }
      }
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

    // Re-assign asset for the new time slot if service has resource requirements
    let newAssetId: string | null = booking.assetId;
    const requirements = (booking.service as any).resourceRequirements || [];
    if (requirements.length > 0) {
      newAssetId = null;
      for (const requirement of requirements) {
        const availableAsset = await this.findAvailableAsset(
          booking.branchId,
          requirement.subType,
          newStart,
          newEnd,
          requirement.quantity,
        );

        if (!availableAsset) {
          throw new BadRequestException(
            `No available ${requirement.subType} for the new time slot`,
          );
        }

        if (!newAssetId) {
          newAssetId = availableAsset.id;
        }
      }
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        startTime: newStart,
        endTime: newEnd,
        resourceId: newResourceId,
        assetId: newAssetId,
      },
      include: { service: true, branch: true, resource: true, asset: true },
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
    const bookings = await this.prisma.booking.findMany({
      where,
      include: {
        service: true,
        branch: { include: { business: { include: { settings: true } } } },
        resource: true,
        asset: true,
      },
      orderBy: { startTime: 'desc' },
    });

    return bookings.map((booking) => {
      const { branch, ...rest } = booking;
      const settings = (branch as any)?.business?.settings;
      const bookingPolicies = (settings?.bookingPolicies as any) ?? {};

      const cancellationPolicy = bookingPolicies.cancellationPolicy ?? {};
      const reschedulePolicy = bookingPolicies.reschedulePolicy ?? {};

      const now = new Date();
      const startTime = new Date(booking.startTime);
      const hoursUntil =
        (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
      const isUpcoming =
        booking.status !== 'CANCELLED' &&
        booking.status !== 'COMPLETED' &&
        booking.status !== 'NO_SHOW' &&
        startTime > now;

      // canCancel: appointment must be upcoming, policy must be enabled,
      // and we must still be outside the cancellation deadline
      let canCancel = false;
      let cancellationDisabled = false; // business has turned off online cancellations
      let cancelCutoffTime: string | null = null; // ISO datetime — the last moment to cancel
      let cancelDeadlineHours: number | null = null;
      if (isUpcoming) {
        if (cancellationPolicy.enabled === false) {
          canCancel = false;
          cancellationDisabled = true;
        } else {
          const deadlineHours = cancellationPolicy.hoursBeforeAppointment ?? 0;
          cancelDeadlineHours = deadlineHours;
          canCancel = hoursUntil >= deadlineHours;
          if (deadlineHours > 0) {
            // cutoff = appointment start − deadline hours
            cancelCutoffTime = new Date(
              startTime.getTime() - deadlineHours * 60 * 60 * 1000,
            ).toISOString();
          }
        }
      }

      // canReschedule: same logic with reschedule policy
      let canReschedule = false;
      let rescheduleCutoffTime: string | null = null;
      let rescheduleDeadlineHours: number | null = null;
      if (isUpcoming) {
        if (reschedulePolicy.enabled === false) {
          canReschedule = false;
        } else {
          const deadlineHours = reschedulePolicy.hoursBeforeAppointment ?? 0;
          rescheduleDeadlineHours = deadlineHours;
          canReschedule = hoursUntil >= deadlineHours;
          if (deadlineHours > 0) {
            rescheduleCutoffTime = new Date(
              startTime.getTime() - deadlineHours * 60 * 60 * 1000,
            ).toISOString();
          }
        }
      }

      return {
        ...rest,
        branch: {
          id: branch?.id,
          name: branch?.name,
          address: branch?.address,
          mobile: branch?.mobile,
        },
        canCancel,
        canReschedule,
        cancellationDisabled,
        ...(cancelDeadlineHours !== null && { cancelDeadlineHours }),
        ...(cancelCutoffTime !== null && { cancelCutoffTime }),
        ...(rescheduleDeadlineHours !== null && { rescheduleDeadlineHours }),
        ...(rescheduleCutoffTime !== null && { rescheduleCutoffTime }),
      };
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

    // Enforce cancellation policy
    const settings = await this.getBusinessSettings(booking.branchId);
    const cancellationPolicy =
      settings?.bookingPolicies?.cancellationPolicy;

    if (cancellationPolicy) {
      // Check if cancellations are allowed
      if (cancellationPolicy.enabled === false) {
        throw new BadRequestException(
          'Online cancellations are not allowed for this business. Please contact the business directly.',
        );
      }

      // Check cancellation deadline
      const deadlineHours = cancellationPolicy.hoursBeforeAppointment;
      if (deadlineHours && deadlineHours > 0) {
        const now = new Date();
        const bookingStart = new Date(booking.startTime);
        const hoursUntilBooking =
          (bookingStart.getTime() - now.getTime()) / (1000 * 60 * 60);

        if (hoursUntilBooking < deadlineHours) {
          throw new BadRequestException(
            `Cancellations must be made at least ${deadlineHours} hour(s) before the appointment`,
          );
        }
      }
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
          asset: true,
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

  // --- Admin Update Booking Details ---
  async updateBooking(
    bookingId: string,
    dto: UpdateBookingDto,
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
      include: {
        service: true,
        resource: true,
        user: true,
        branch: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: dto.status as any,
        paymentStatus: dto.paymentStatus as any,
        paymentReference: dto.paymentReference,
        paymentMethod: dto.paymentMethod,
        isStarred: dto.isStarred,
        businessNotes: dto.businessNotes,
        notes: dto.notes,
      },
      include: {
        service: true,
        resource: true,
        user: true,
        branch: true,
      },
    });
  }

  // --- Get Single Booking Details (Admin) ---
  async getBookingDetails(bookingId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        branch: { businessId: admin.businessId },
      },
      include: {
        service: true,
        resource: true,
        asset: true,
        session: true,
        user: true,
        branch: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return booking;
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
      include: { resourceRequirements: true },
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

    // Auto-assign asset based on service resource requirements
    let assignedAssetId: string | null = null;
    const requirements = (service as any).resourceRequirements || [];
    if (requirements.length > 0) {
      for (const requirement of requirements) {
        const availableAsset = await this.findAvailableAsset(
          branchId,
          requirement.subType,
          startDateTime,
          endDateTime,
          requirement.quantity,
        );

        if (!availableAsset) {
          throw new BadRequestException(
            `No available ${requirement.subType} for the requested time slot`,
          );
        }

        if (!assignedAssetId) {
          assignedAssetId = availableAsset.id;
        }
      }
    }

    return this.prisma.booking.create({
      data: {
        userId: userId || undefined,
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        assetId: assignedAssetId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: (status as any) || 'CONFIRMED',
        customerName,
        customerEmail,
        customerPhone,
        bookedBy: 'admin',
      },
      include: { service: true, branch: true, resource: true, asset: true },
    });
  }
}
