import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto } from 'src/dto/staff/create-staff.dto';
import { UpdateStaffDto } from 'src/dto/staff/update-staff.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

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
    
    const currentMode = (existingStaff as any).bookingMode;
    const pendingMode = (existingStaff as any).pendingBookingMode;
    const effectiveDate = (existingStaff as any).bookingModeEffectiveDate;
    
    // Case 0: Frontend explicitly sends pendingBookingMode: null to cancel transition
    // Use options.cancelPendingTransition because ValidationPipe strips null values from DTO
    if (options?.cancelPendingTransition && pendingMode) {
      // Validate no bookings in pending period before cancelling
      await this.validateNoBookingsInPendingPeriod(existingStaff.id, pendingMode, effectiveDate);
      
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
        // Admin wants to revert to current mode, need to check for bookings in pending period
        await this.validateNoBookingsInPendingPeriod(existingStaff.id, pendingMode, effectiveDate);
        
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
          await this.validateNoBookingsInPendingPeriod(existingStaff.id, pendingMode, effectiveDate);
        }
        
        // Safe to proceed with new transition
        bookingModeData = await this.handleBookingModeTransition(
          existingStaff,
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
    return this.prisma.resource.update({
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
  }

  /**
   * Handle booking mode transition (STATIC <-> DYNAMIC)
   * Mode change takes effect after the last existing booking or at specified date
   */
  private async handleBookingModeTransition(
    staff: any,
    newMode: string,
    requestedEffectiveDate?: string,
  ) {
    const currentMode = staff.bookingMode;
    const now = new Date();

    // Find the last future booking for this staff
    const lastFutureBooking = await this.prisma.booking.findFirst({
      where: {
        resourceId: staff.id,
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        startTime: { gte: now },
      },
      orderBy: { startTime: 'desc' },
    });

    // If switching FROM STATIC, check for future session bookings
    let lastSessionBooking = null;
    if (currentMode === 'STATIC') {
      // Get sessions for this resource, then find bookings for those sessions
      const sessions = await (this.prisma as any).session.findMany({
        where: { resourceId: staff.id },
        select: { id: true },
      });
      const sessionIds = sessions.map((s: any) => s.id);
      
      if (sessionIds.length > 0) {
        lastSessionBooking = await this.prisma.booking.findFirst({
          where: {
            sessionId: { in: sessionIds },
            status: { notIn: ['CANCELLED', 'COMPLETED'] },
            startTime: { gte: now },
          },
          orderBy: { startTime: 'desc' },
        });
      }
    }

    // Determine the effective date
    let effectiveDate: Date;
    
    const lastBookingDate = lastFutureBooking?.endTime || lastSessionBooking?.endTime;
    
    if (requestedEffectiveDate) {
      const requested = new Date(requestedEffectiveDate);
      // Must be after the last booking
      if (lastBookingDate && requested < lastBookingDate) {
        throw new BadRequestException(
          `Booking mode change cannot take effect before ${lastBookingDate.toISOString().split('T')[0]}. ` +
          `There are existing bookings until that date.`,
        );
      }
      effectiveDate = requested;
    } else if (lastBookingDate) {
      // Default: day after last booking ends
      effectiveDate = new Date(lastBookingDate);
      effectiveDate.setDate(effectiveDate.getDate() + 1);
      effectiveDate.setHours(0, 0, 0, 0);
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
    effectiveDate: Date,
  ) {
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
    const staff = await this.findOne(staffId, currentUser);
    
    const now = new Date();
    const futureBookingsCount = await this.prisma.booking.count({
      where: {
        resourceId: staffId,
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        startTime: { gte: now },
      },
    });

    // Count future session bookings if STATIC
    let futureSessionBookingsCount = 0;
    if ((staff as any).bookingMode === 'STATIC') {
      // Get sessions for this resource, then count bookings
      const sessions = await (this.prisma as any).session.findMany({
        where: { resourceId: staffId },
        select: { id: true },
      });
      const sessionIds = sessions.map((s: any) => s.id);
      
      if (sessionIds.length > 0) {
        futureSessionBookingsCount = await this.prisma.booking.count({
          where: {
            sessionId: { in: sessionIds },
            status: { notIn: ['CANCELLED', 'COMPLETED'] },
            startTime: { gte: now },
          },
        });
      }
    }

    return {
      currentMode: (staff as any).bookingMode,
      pendingMode: (staff as any).pendingBookingMode,
      effectiveDate: (staff as any).bookingModeEffectiveDate,
      futureBookingsCount,
      futureSessionBookingsCount,
      canChangeImmediately: futureBookingsCount === 0 && futureSessionBookingsCount === 0,
    };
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

    const staff = await this.prisma.resource.findFirst({
      where: {
        id: staffId,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
    });

    if (!staff) {
      throw new NotFoundException('Staff not found');
    }

    const pendingMode = (staff as any).pendingBookingMode;
    const effectiveDate = (staff as any).bookingModeEffectiveDate;

    if (!pendingMode) {
      throw new BadRequestException('No pending booking mode transition to cancel');
    }

    // Validate no bookings have been made in the pending period
    await this.validateNoBookingsInPendingPeriod(staffId, pendingMode, effectiveDate);

    return this.prisma.resource.update({
      where: { id: staffId },
      data: {
        pendingBookingMode: null,
        bookingModeEffectiveDate: null,
      },
    });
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
