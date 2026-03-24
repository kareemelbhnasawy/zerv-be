import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto } from 'src/dto/staff/create-staff.dto';
import { UpdateStaffDto } from 'src/dto/staff/update-staff.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

type BookingModeStatusResponse = {
  currentBookingMode: string;
  pendingBookingMode: string | null;
  effectiveDate: string;
  latestExistingBookingEnd: string | null;
  hasFutureBookings: boolean;
  canApplyImmediately: boolean;
};

type BookingModeState = {
  id: string;
  bookingMode: string;
  pendingBookingMode: string | null;
  bookingModeEffectiveDate: Date | null;
};

@Injectable()
export class StaffService {
  constructor(
    private prisma: PrismaService,
    private mediaLib: MediaLibService,
  ) {}

  async create(dto: CreateStaffDto, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    const branch = await this.prisma.branch.findFirst({
      where: { id: dto.branchId, businessId: admin.businessId },
    });
    if (!branch) {
      throw new NotFoundException(
        'Branch not found or does not belong to your business',
      );
    }
    return this.prisma.resource.create({
      data: {
        name: dto.name,
        title: dto.title,
        type: 'STAFF',
        bookingMode: dto.bookingMode || 'DYNAMIC',
        maxConcurrent: 1,
        mobile: dto.mobile,
        email: dto.email,
        branchId: dto.branchId,
        profilePhoto: dto.profilePhoto,
        color: dto.color,
        description: dto.description,
        slotInterval: dto.slotInterval ?? 30,
        slotDuration: dto.slotDuration,
        services: dto.serviceIds
          ? {
              connect: dto.serviceIds.map((id) => ({ id })),
            }
          : undefined,
      },
    });
  }

  async findAll(currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    
    // Apply any pending booking mode transitions that are due
    await this.applyPendingBookingModeTransitions(admin.businessId);
    
    const staff = await this.prisma.resource.findMany({
      where: {
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
      include: { services: true, branch: true },
    });
    const res = await Promise.all(
      staff.map(async (sta) => {
        if (sta.profilePhoto) {
          const profilePhotoUrl = await this.mediaLib.getAssetFile(
            sta.profilePhoto,
          );
          return { ...sta, profilePhotoUrl };
        }
        return sta;
      }),
    );
    return res;
  }

  async findPublicByBusinessId(businessId: string) {
    const business = await this.prisma.business.findFirst({
      where: {
        id: businessId,
        approved: true,
      },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }

    await this.applyPendingBookingModeTransitions(businessId);

    const staff = await this.prisma.resource.findMany({
      where: {
        type: 'STAFF',
        branch: { businessId },
      },
      include: { services: true, branch: true },
    });

    return Promise.all(
      staff.map(async (member) => {
        if (member.profilePhoto) {
          const profilePhotoUrl = await this.mediaLib.getAssetFile(
            member.profilePhoto,
          );
          return { ...member, profilePhotoUrl };
        }

        return member;
      }),
    );
  }

  async findOne(id: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    
    // Apply any pending booking mode transition for this staff
    await this.applyPendingBookingModeTransitionForResource(id);
    
    const staff = await this.prisma.resource.findFirst({
      where: {
        id,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
      include: { services: true, branch: true, schedules: true, breaks: true },
    });
    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }
    if (staff.profilePhoto) {
      const profilePhotoUrl = await this.mediaLib.getAssetFile(
        staff.profilePhoto,
      );
      return { ...staff, profilePhotoUrl };
    }
    return staff;
  }

  async update(
    dto: UpdateStaffDto,
    currentUser: any,
    options?: { cancelPendingTransition?: boolean },
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const existingStaff = await this.prisma.resource.findFirst({
      where: {
        id: dto.id,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
    });
    if (!existingStaff) {
      throw new NotFoundException(
        'Staff not found or does not belong to your business',
      );
    }
    await this.applyPendingBookingModeTransitionForResource(existingStaff.id);
    const refreshedStaff = (await this.prisma.resource.findUnique({
      where: { id: existingStaff.id },
      select: {
        id: true,
        bookingMode: true,
        pendingBookingMode: true,
        bookingModeEffectiveDate: true,
      },
    })) as BookingModeState | null;
    if (!refreshedStaff) {
      throw new NotFoundException(
        'Staff not found or does not belong to your business',
      );
    }

    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, businessId: admin.businessId },
      });
      if (!branch) {
        throw new NotFoundException(
          'Branch not found or does not belong to your business',
        );
      }
    }

    // Handle booking mode transition
    let bookingModeData: any = {};
    let skipBookingModeInDto = false;
    const shouldReturnBookingModeStatus =
      !!dto.bookingMode || !!options?.cancelPendingTransition;

    const currentMode = refreshedStaff.bookingMode;
    const pendingMode = refreshedStaff.pendingBookingMode;
    const effectiveDate = refreshedStaff.bookingModeEffectiveDate;

    // Case 0: Frontend explicitly sends pendingBookingMode: null to cancel transition
    // Use options.cancelPendingTransition because ValidationPipe strips null values from DTO
    if (options?.cancelPendingTransition && pendingMode) {
      this.ensurePendingTransitionIsCancelable(effectiveDate);
      // Validate no bookings in pending period before cancelling
      await this.validateNoBookingsInPendingPeriod(
        refreshedStaff.id,
        pendingMode,
        effectiveDate,
      );

      bookingModeData = {
        pendingBookingMode: null,
        bookingModeEffectiveDate: null,
      };
      // Remove these from staffData so they don't overwrite
      delete (dto as any).pendingBookingMode;
      delete (dto as any).bookingModeEffectiveDate;
    }
    else if (dto.bookingMode) {
      // Case 1: Trying to change to the same mode that's already pending → cancel pending transition
      if (pendingMode && dto.bookingMode === currentMode) {
        this.ensurePendingTransitionIsCancelable(effectiveDate);
        // Admin wants to revert to current mode, need to check for bookings in pending period
        await this.validateNoBookingsInPendingPeriod(
          refreshedStaff.id,
          pendingMode,
          effectiveDate,
        );

        // Safe to cancel
        bookingModeData = {
          pendingBookingMode: null,
          bookingModeEffectiveDate: null,
        };
        skipBookingModeInDto = true; // Don't change bookingMode, it's already correct
      }
      // Case 2: Trying to change to a different mode than current
      else if (dto.bookingMode !== currentMode) {
        // If there's already a pending transition, check for bookings in that period first
        if (pendingMode && effectiveDate) {
          this.ensurePendingTransitionIsCancelable(effectiveDate);
          await this.validateNoBookingsInPendingPeriod(
            refreshedStaff.id,
            pendingMode,
            effectiveDate,
          );
        }

        // Safe to proceed with new transition
        bookingModeData = await this.handleBookingModeTransition(
          refreshedStaff,
          dto.bookingMode,
          dto.bookingModeEffectiveDate,
        );
        // If transition is scheduled (not immediate), don't apply bookingMode from DTO
        if (bookingModeData.pendingBookingMode && !bookingModeData.bookingMode) {
          skipBookingModeInDto = true;
        }
      }
      // Case 3: dto.bookingMode === currentMode && no pending → no change needed
    }

    const { id, serviceIds, bookingModeEffectiveDate, bookingMode, ...staffData } = dto;
    const updatedStaff = await this.prisma.resource.update({
      where: { id },
      data: {
        ...staffData,
        // Only include bookingMode from DTO if NOT a scheduled transition
        ...(bookingMode && !skipBookingModeInDto ? { bookingMode } : {}),
        ...bookingModeData,
        services: serviceIds
          ? {
              set: serviceIds.map((id) => ({ id })),
            }
          : undefined,
      },
      include: {
        services: true,
        branch: true,
        schedules: true,
        breaks: true,
      },
    });

    if (shouldReturnBookingModeStatus) {
      const latestExistingBookingEnd =
        await this.getLatestExistingBookingEndForStaff(updatedStaff.id);
      return this.buildBookingModeStatusResponse(
        updatedStaff as BookingModeState,
        latestExistingBookingEnd,
      );
    }

    return updatedStaff;
  }

  /**
   * Handle booking mode transition (STATIC <-> DYNAMIC).
   * Earliest transition is start of the next UTC day after the latest existing booking day.
   */
  private async handleBookingModeTransition(
    staff: BookingModeState,
    newMode: string,
    requestedEffectiveDate?: string,
  ) {
    const now = new Date();
    const latestExistingBookingEnd =
      await this.getLatestExistingBookingEndForStaff(staff.id);
    const minimumEffectiveDate = latestExistingBookingEnd
      ? this.getNextDayStartUtc(latestExistingBookingEnd)
      : null;

    // Determine the effective date
    let effectiveDate: Date;

    if (requestedEffectiveDate) {
      const requested = new Date(requestedEffectiveDate);
      if (Number.isNaN(requested.getTime())) {
        throw new BadRequestException('Invalid bookingModeEffectiveDate');
      }
      // Must be on or after next day start following the latest booking day
      if (minimumEffectiveDate && requested < minimumEffectiveDate) {
        throw new BadRequestException(
          `Booking mode change cannot take effect before ${minimumEffectiveDate.toISOString()}. ` +
            `There are existing bookings on the latest day.`,
        );
      }
      effectiveDate = requested;
    } else if (minimumEffectiveDate) {
      // Default: start of next day after latest existing booking day
      effectiveDate = minimumEffectiveDate;
    } else {
      // No future bookings - can change immediately
      return {
        bookingMode: newMode,
        pendingBookingMode: null,
        bookingModeEffectiveDate: null,
      };
    }

    // If effective date is today or in the past, apply immediately
    if (effectiveDate <= now) {
      return {
        bookingMode: newMode,
        pendingBookingMode: null,
        bookingModeEffectiveDate: null,
      };
    }

    // Schedule the mode change for the future
    return {
      pendingBookingMode: newMode,
      bookingModeEffectiveDate: effectiveDate,
    };
  }

  /**
   * Validate that no bookings have been made in the pending mode period.
   * This prevents cancelling or changing a transition when customers have
   * already booked using the pending mode (e.g., booked a session for STATIC).
   */
  private async validateNoBookingsInPendingPeriod(
    resourceId: string,
    pendingMode: string,
    effectiveDate: Date | null,
  ) {
    if (!effectiveDate) {
      return;
    }
    const effectiveDateObj = new Date(effectiveDate);
    
    if (pendingMode === 'STATIC') {
      // Check for session bookings after effective date
      const sessions = await this.prisma.session.findMany({
        where: { resourceId },
        select: { id: true },
      });
      const sessionIds = sessions.map((s) => s.id);
      
      if (sessionIds.length > 0) {
        const sessionBookingsCount = await this.prisma.booking.count({
          where: {
            sessionId: { in: sessionIds },
            status: { notIn: ['CANCELLED', 'COMPLETED'] },
            startTime: { gte: effectiveDateObj },
          },
        });
        
        if (sessionBookingsCount > 0) {
          throw new BadRequestException(
            `Cannot cancel or change this transition. There are ${sessionBookingsCount} session booking(s) ` +
            `already made for dates after ${effectiveDateObj.toISOString().split('T')[0]}. ` +
            `Please cancel those bookings first or let the transition complete.`,
          );
        }
      }
    } else {
      // DYNAMIC mode - check for regular bookings after effective date
      const bookingsCount = await this.prisma.booking.count({
        where: {
          resourceId,
          sessionId: null, // Dynamic bookings don't have sessionId
          status: { notIn: ['CANCELLED', 'COMPLETED'] },
          startTime: { gte: effectiveDateObj },
        },
      });
      
      if (bookingsCount > 0) {
        throw new BadRequestException(
          `Cannot cancel or change this transition. There are ${bookingsCount} booking(s) ` +
          `already made for dates after ${effectiveDateObj.toISOString().split('T')[0]}. ` +
          `Please cancel those bookings first or let the transition complete.`,
        );
      }
    }
  }

  /**
   * Get staff booking mode status including pending transitions
   */
  async getBookingModeStatus(staffId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const existingStaff = await this.prisma.resource.findFirst({
      where: {
        id: staffId,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
      select: {
        id: true,
        bookingMode: true,
        pendingBookingMode: true,
        bookingModeEffectiveDate: true,
      },
    });
    if (!existingStaff) {
      throw new NotFoundException('Staff member not found');
    }

    await this.applyPendingBookingModeTransitionForResource(staffId);
    const staff = (await this.prisma.resource.findUnique({
      where: { id: staffId },
      select: {
        id: true,
        bookingMode: true,
        pendingBookingMode: true,
        bookingModeEffectiveDate: true,
      },
    })) as BookingModeState | null;
    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }

    const latestExistingBookingEnd =
      await this.getLatestExistingBookingEndForStaff(staffId);
    return this.buildBookingModeStatusResponse(staff, latestExistingBookingEnd);
  }

  /**
   * Get the effective booking mode for a resource at a specific date.
   * This considers pending transitions - if the booking date is after the
   * transition effective date, returns the pending mode.
   * 
   * Use this when creating bookings to ensure correct mode is applied.
   */
  async getEffectiveBookingModeAtDate(resourceId: string, bookingDate: Date): Promise<string> {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
    });

    if (!resource) {
      throw new NotFoundException('Resource not found');
    }

    const currentMode = (resource as any).bookingMode;
    const pendingMode = (resource as any).pendingBookingMode;
    const effectiveDate = (resource as any).bookingModeEffectiveDate;

    // If there's a pending transition and the booking date is on or after the effective date
    if (pendingMode && effectiveDate && bookingDate >= new Date(effectiveDate)) {
      return pendingMode;
    }

    return currentMode;
  }

  /**
   * Cancel a pending booking mode transition
   */
  async cancelBookingModeTransition(staffId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const staff = (await this.prisma.resource.findFirst({
      where: {
        id: staffId,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
      select: {
        id: true,
        bookingMode: true,
        pendingBookingMode: true,
        bookingModeEffectiveDate: true,
      },
    })) as BookingModeState | null;

    if (!staff) {
      throw new NotFoundException('Staff not found');
    }

    if (!staff.pendingBookingMode) {
      throw new BadRequestException('No pending booking mode transition to cancel');
    }
    this.ensurePendingTransitionIsCancelable(staff.bookingModeEffectiveDate);

    // Validate no bookings have been made in the pending period
    await this.validateNoBookingsInPendingPeriod(
      staffId,
      staff.pendingBookingMode,
      staff.bookingModeEffectiveDate,
    );

    const updatedStaff = (await this.prisma.resource.update({
      where: { id: staffId },
      data: {
        pendingBookingMode: null,
        bookingModeEffectiveDate: null,
      },
      select: {
        id: true,
        bookingMode: true,
        pendingBookingMode: true,
        bookingModeEffectiveDate: true,
      },
    })) as BookingModeState;
    const latestExistingBookingEnd =
      await this.getLatestExistingBookingEndForStaff(staffId);
    return this.buildBookingModeStatusResponse(
      updatedStaff,
      latestExistingBookingEnd,
    );
  }

  async remove(id: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    const staff = await this.prisma.resource.findFirst({
      where: {
        id,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
    });
    if (!staff) {
      throw new NotFoundException(
        'Staff not found or does not belong to your business',
      );
    }
    await this.prisma.resource.delete({
      where: { id },
    });
    return { message: 'Staff member deleted successfully' };
  }

  private ensurePendingTransitionIsCancelable(effectiveDate: Date | null) {
    if (effectiveDate && effectiveDate <= new Date()) {
      throw new ConflictException(
        'Pending booking mode transition is already effective and cannot be cancelled.',
      );
    }
  }

  private buildBookingModeStatusResponse(
    resource: BookingModeState,
    latestExistingBookingEnd: Date | null,
  ): BookingModeStatusResponse {
    const hasFutureBookings = !!latestExistingBookingEnd;
    const effectiveDate =
      resource.bookingModeEffectiveDate || latestExistingBookingEnd || new Date();

    return {
      currentBookingMode: resource.bookingMode,
      pendingBookingMode: resource.pendingBookingMode,
      effectiveDate: effectiveDate.toISOString(),
      latestExistingBookingEnd: latestExistingBookingEnd
        ? latestExistingBookingEnd.toISOString()
        : null,
      hasFutureBookings,
      canApplyImmediately: !hasFutureBookings,
    };
  }

  private maxDate(first: Date | null, second: Date | null): Date | null {
    if (!first) {
      return second;
    }
    if (!second) {
      return first;
    }
    return first >= second ? first : second;
  }

  private async getLatestExistingBookingEndForStaff(
    staffId: string,
  ): Promise<Date | null> {
    const now = new Date();
    const directBooking = await this.prisma.booking.findFirst({
      where: {
        resourceId: staffId,
        sessionId: null,
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        endTime: { gte: now },
      },
      orderBy: { endTime: 'desc' },
      select: { endTime: true },
    });

    const sessions = await this.prisma.session.findMany({
      where: { resourceId: staffId },
      select: { id: true },
    });
    const sessionIds = sessions.map((session) => session.id);

    let sessionBooking: { endTime: Date } | null = null;
    if (sessionIds.length > 0) {
      sessionBooking = await this.prisma.booking.findFirst({
        where: {
          sessionId: { in: sessionIds },
          status: { notIn: ['CANCELLED', 'COMPLETED'] },
          endTime: { gte: now },
        },
        orderBy: { endTime: 'desc' },
        select: { endTime: true },
      });
    }

    return this.maxDate(
      directBooking?.endTime ?? null,
      sessionBooking?.endTime ?? null,
    );
  }

  private getNextDayStartUtc(date: Date): Date {
    const next = new Date(date);
    next.setUTCHours(0, 0, 0, 0);
    next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }

  /**
   * Apply pending booking mode transitions that are due for all staff in a business
   */
  private async applyPendingBookingModeTransitions(businessId: string) {
    const now = new Date();
    const staffWithPendingTransitions = await this.prisma.resource.findMany({
      where: {
        type: 'STAFF',
        branch: { businessId },
        pendingBookingMode: { not: null },
        bookingModeEffectiveDate: { lte: now },
      },
    });

    for (const staff of staffWithPendingTransitions) {
      await this.prisma.resource.update({
        where: { id: staff.id },
        data: {
          bookingMode: staff.pendingBookingMode,
          pendingBookingMode: null,
          bookingModeEffectiveDate: null,
        },
      });
    }
  }

  /**
   * Apply a pending booking mode transition for a specific staff if due
   */
  private async applyPendingBookingModeTransitionForResource(staffId: string) {
    const now = new Date();
    const staff = await this.prisma.resource.findFirst({
      where: {
        id: staffId,
        type: 'STAFF',
        pendingBookingMode: { not: null },
        bookingModeEffectiveDate: { lte: now },
      },
    });

    if (staff) {
      await this.prisma.resource.update({
        where: { id: staffId },
        data: {
          bookingMode: staff.pendingBookingMode,
          pendingBookingMode: null,
          bookingModeEffectiveDate: null,
        },
      });
    }
  }
}
