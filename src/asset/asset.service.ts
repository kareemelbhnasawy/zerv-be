import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssetDto } from 'src/dto/asset/create-asset.dto';
import { UpdateAssetDto } from 'src/dto/asset/update-asset.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

@Injectable()
export class AssetService {
  constructor(
    private prisma: PrismaService,
    private mediaLib: MediaLibService,
  ) {}

  async create(dto: CreateAssetDto, currentUser: any) {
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
        type: 'ASSET',
        subType: dto.subType,
        bookingMode: dto.bookingMode || 'DYNAMIC',
        maxConcurrent: dto.maxConcurrent ?? 1,
        description: dto.description,
        branchId: dto.branchId,
        image: dto.image,
        color: dto.color,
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
    
    const assets = await this.prisma.resource.findMany({
      where: {
        type: 'ASSET',
        branch: { businessId: admin.businessId },
      },
      include: { services: true, branch: true },
    });
    const res = await Promise.all(
      assets.map(async (asset) => {
        if (asset.image) {
          const imageUrl = await this.mediaLib.getAssetFile(asset.image);
          return { ...asset, imageUrl };
        }
        return asset;
      }),
    );
    return res;
  }

  async findOne(id: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    
    // Apply any pending booking mode transition for this asset
    await this.applyPendingBookingModeTransitionForResource(id);
    
    const asset = await this.prisma.resource.findFirst({
      where: {
        id,
        type: 'ASSET',
        branch: { businessId: admin.businessId },
      },
      include: { services: true, branch: true, schedules: true, breaks: true },
    });
    if (!asset) {
      throw new NotFoundException('Asset not found');
    }
    if (asset.image) {
      const imageUrl = await this.mediaLib.getAssetFile(asset.image);
      return { ...asset, imageUrl };
    }
    return asset;
  }

  async update(
    dto: UpdateAssetDto,
    currentUser: any,
    options?: { cancelPendingTransition?: boolean },
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const existingAsset = await this.prisma.resource.findFirst({
      where: {
        id: dto.id,
        type: 'ASSET',
        branch: { businessId: admin.businessId },
      },
    });
    if (!existingAsset) {
      throw new NotFoundException(
        'Asset not found or does not belong to your business',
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
    
    const currentMode = (existingAsset as any).bookingMode;
    const pendingMode = (existingAsset as any).pendingBookingMode;
    const effectiveDate = (existingAsset as any).bookingModeEffectiveDate;
    
    // Case 0: Frontend explicitly sends pendingBookingMode: null to cancel transition
    // Use options.cancelPendingTransition because ValidationPipe strips null values from DTO
    if (options?.cancelPendingTransition && pendingMode) {
      // Validate no bookings in pending period before cancelling
      await this.validateNoBookingsInPendingPeriod(existingAsset.id, pendingMode, effectiveDate);
      
      bookingModeData = {
        pendingBookingMode: null,
        bookingModeEffectiveDate: null,
      };
      // Remove these from assetData so they don't overwrite
      delete (dto as any).pendingBookingMode;
      delete (dto as any).bookingModeEffectiveDate;
    }
    else if (dto.bookingMode) {
      // Case 1: Trying to change to the same mode that's already pending → cancel pending transition
      if (pendingMode && dto.bookingMode === currentMode) {
        // Admin wants to revert to current mode, need to check for bookings in pending period
        await this.validateNoBookingsInPendingPeriod(existingAsset.id, pendingMode, effectiveDate);
        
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
          await this.validateNoBookingsInPendingPeriod(existingAsset.id, pendingMode, effectiveDate);
        }
        
        // Safe to proceed with new transition
        bookingModeData = await this.handleBookingModeTransition(
          existingAsset,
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

    const { id, serviceIds, bookingModeEffectiveDate, bookingMode, ...assetData } = dto;
    
    // Remove bookingMode from update if we're handling it via transition or skipping
    if (skipBookingModeInDto || Object.keys(bookingModeData).length > 0) {
      delete (assetData as any).bookingMode;
    }
    
    return this.prisma.resource.update({
      where: { id },
      data: {
        ...assetData,
        ...bookingModeData,
        services: serviceIds
          ? {
              set: serviceIds.map((id) => ({ id })),
            }
          : undefined,
      },
    });
  }

  /**
   * Handle booking mode transition (STATIC <-> DYNAMIC)
   * Mode change takes effect after the last existing booking or at specified date
   */
  private async handleBookingModeTransition(
    asset: any,
    newMode: string,
    requestedEffectiveDate?: string,
  ) {
    const currentMode = asset.bookingMode;
    const now = new Date();

    // Find the last future booking for this asset
    const lastFutureBooking = await this.prisma.booking.findFirst({
      where: {
        assetId: asset.id,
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
        where: { resourceId: asset.id },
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
          OR: [
            { resourceId },
            { assetId: resourceId },
          ],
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
   * Get asset booking mode status including pending transitions
   */
  async getBookingModeStatus(assetId: string, currentUser: any) {
    const asset = await this.findOne(assetId, currentUser);
    
    const now = new Date();
    const futureBookingsCount = await this.prisma.booking.count({
      where: {
        assetId,
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        startTime: { gte: now },
      },
    });

    // Count future session bookings if STATIC
    let futureSessionBookingsCount = 0;
    if ((asset as any).bookingMode === 'STATIC') {
      const sessions = await (this.prisma as any).session.findMany({
        where: { resourceId: assetId },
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
      currentMode: (asset as any).bookingMode,
      pendingMode: (asset as any).pendingBookingMode,
      effectiveDate: (asset as any).bookingModeEffectiveDate,
      futureBookingsCount,
      futureSessionBookingsCount,
      canChangeImmediately: futureBookingsCount === 0 && futureSessionBookingsCount === 0,
    };
  }

  /**
   * Get the effective booking mode for an asset at a specific date.
   * This considers pending transitions - if the booking date is after the
   * transition effective date, returns the pending mode.
   * 
   * Use this when creating bookings to ensure correct mode is applied.
   */
  async getEffectiveBookingModeAtDate(assetId: string, bookingDate: Date): Promise<string> {
    const asset = await this.prisma.resource.findUnique({
      where: { id: assetId },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const currentMode = (asset as any).bookingMode;
    const pendingMode = (asset as any).pendingBookingMode;
    const effectiveDate = (asset as any).bookingModeEffectiveDate;

    // If there's a pending transition and the booking date is on or after the effective date
    if (pendingMode && effectiveDate && bookingDate >= new Date(effectiveDate)) {
      return pendingMode;
    }

    return currentMode;
  }

  /**
   * Cancel a pending booking mode transition
   */
  async cancelBookingModeTransition(assetId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const asset = await this.prisma.resource.findFirst({
      where: {
        id: assetId,
        type: 'ASSET',
        branch: { businessId: admin.businessId },
      },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const pendingMode = (asset as any).pendingBookingMode;
    const effectiveDate = (asset as any).bookingModeEffectiveDate;

    if (!pendingMode) {
      throw new BadRequestException('No pending booking mode transition to cancel');
    }

    // Validate no bookings have been made in the pending period
    await this.validateNoBookingsInPendingPeriod(assetId, pendingMode, effectiveDate);

    return this.prisma.resource.update({
      where: { id: assetId },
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
    const asset = await this.prisma.resource.findFirst({
      where: {
        id,
        type: 'ASSET',
        branch: { businessId: admin.businessId },
      },
    });
    if (!asset) {
      throw new NotFoundException(
        'Asset not found or does not belong to your business',
      );
    }
    await this.prisma.resource.delete({
      where: { id },
    });
    return { message: 'Asset deleted successfully' };
  }

  /**
   * Apply pending booking mode transitions that are due for all assets in a business
   */
  private async applyPendingBookingModeTransitions(businessId: string) {
    const now = new Date();
    const assetsWithPendingTransitions = await this.prisma.resource.findMany({
      where: {
        type: 'ASSET',
        branch: { businessId },
        pendingBookingMode: { not: null },
        bookingModeEffectiveDate: { lte: now },
      },
    });

    for (const asset of assetsWithPendingTransitions) {
      await this.prisma.resource.update({
        where: { id: asset.id },
        data: {
          bookingMode: asset.pendingBookingMode,
          pendingBookingMode: null,
          bookingModeEffectiveDate: null,
        },
      });
    }
  }

  /**
   * Apply a pending booking mode transition for a specific asset if due
   */
  private async applyPendingBookingModeTransitionForResource(assetId: string) {
    const now = new Date();
    const asset = await this.prisma.resource.findFirst({
      where: {
        id: assetId,
        pendingBookingMode: { not: null },
        bookingModeEffectiveDate: { lte: now },
      },
    });

    if (asset) {
      await this.prisma.resource.update({
        where: { id: assetId },
        data: {
          bookingMode: asset.pendingBookingMode,
          pendingBookingMode: null,
          bookingModeEffectiveDate: null,
        },
      });
    }
  }
}
