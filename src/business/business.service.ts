import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { CreateBusinessDto } from 'src/dto/business/create-business';
import { AuthHelperService } from 'src/auth/helper/helper.service';
import { ApprovalBusinessDto } from 'src/dto/business/approve-business';
import { UpdateBusinessRequestDto } from 'src/dto/business/update-business.dto';
import { GetBusinessQueryDto } from 'src/dto/business/get-business-query';
import { MediaLibService } from 'src/media-lib/media-lib.service';
import { MailService } from 'src/mail/mail.service';
import { CompleteOnboardingDto } from 'src/dto/onboarding/complete-onboarding.dto';

@Injectable()
export class BusinessService {
  private readonly onboardingDayMap: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };

  private readonly onboardingCategoryRefMap: Record<string, string> = {
    'cat-1': 'Hair',
    'cat-2': 'Nails',
    'cat-3': 'Skin',
    'cat-4': 'Massage',
    'cat-5': 'Fitness',
    'cat-6': 'Other',
  };

  constructor(
    private prisma: PrismaService,
    private helperAuth: AuthHelperService,
    private mediaLib: MediaLibService,
    private mailService: MailService
  ) {}

  private attachPublicAssignmentIds<T extends { resources?: Array<{ id: string; type: string; subType?: string | null }> }>(
    service: T,
  ) {
    const resources = Array.isArray(service.resources) ? service.resources : [];
    const { resources: _resources, ...rest } = service as T & {
      resources?: Array<{ id: string; type: string; subType?: string | null }>;
    };
    const staffIds = resources
      .filter((resource) => resource.type === 'STAFF')
      .map((resource) => resource.id);
    const roomIds = resources
      .filter(
        (resource) =>
          resource.type === 'ASSET' &&
          String(resource.subType || '').toUpperCase() === 'ROOM',
      )
      .map((resource) => resource.id);

    return {
      ...rest,
      staffIds,
      roomIds,
    };
  }

  private getPublicDomainBaseUrl() {
    const raw = process.env.PUBLIC_APP_DOMAIN || 'https://zerv.app';
    return raw.replace(/\/+$/, '');
  }

  async createWithOwner(dto: CreateBusinessDto) {
    const hashedPassword = await bcrypt.hash(dto.owner.password, 10);
    const { code, expiry } = this.helperAuth.generateVerificationCode();
    await this.mailService.sendOtpEmail(dto.owner.email, {
      name: dto.owner.name,
      otp: code,
      expiresIn: expiry.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
    return this.prisma.business.create({
      data: {
        name: dto.name,
        email: dto.email,
        description: dto.description,
        socialLinks: {
          create: dto.socialLinks || [],
        },
        admins: {
          create: {
            name: dto.owner.name,
            email: dto.owner.email,
            password: hashedPassword,
            isOwner: true,
            verificationToken: code,
            verificationTokenExpiry: expiry,
          },
        },
      },
      include: { admins: { select: { verificationToken: true } } },
    });
  }

  async approveBusiness(dto: ApprovalBusinessDto) {
    return this.prisma.business.update({
      where: { id: dto.id },
      data: { approved: true },
    });
  }

  async approveBusinessRequest(dto: ApprovalBusinessDto) {
    const request = await this.prisma.businessChangeRequest.delete({
      where: { id: dto.id },
    });
    return await this.prisma.business.update({
      where: { id: request.businessId },
      data: {
        name: request.name ?? undefined,
        slug: request.slug ?? undefined,
        email: request.email ?? undefined,
        phone: request.phone ?? undefined,
        website: request.website ?? undefined,
        description: request.description ?? undefined,
        logo: request.logo ?? undefined,
        coverImage: request.coverImage ?? undefined,
        timezone: request.timezone ?? undefined,
        language: request.language ?? undefined,
        socialLinks: {
          deleteMany: {},
          create:
            request.socialLinks?.map((link: any) => ({
              platform: link.platform,
              url: link.url,
            })) || [],
        },
      },
    });
  }

  async deleteBusiness(dto: ApprovalBusinessDto) {
    return this.prisma.business.delete({
      where: { id: dto.id },
    });
  }

  async deleteBusinessRequest(dto: ApprovalBusinessDto) {
    return this.prisma.businessChangeRequest.delete({
      where: { id: dto.id },
    });
  }

  async pendingBusiness() {
    const businesses = await this.prisma.business.findMany({
      where: { approved: false },
      include: {
        admins: {
          select: { isOwner: true, name: true, email: true },
          where: { verified: true },
        },
        socialLinks: true,
      },
    });
    let res = await Promise.all(
      businesses.map(async (business) => {
        if (business.logo) {
          const logoUrl = await this.mediaLib.getAssetFile(business.logo);
          return { ...business, logoUrl };
        }
        return business;
      }),
    );
    return res;
  }

  async pendingBusinessRequests() {
    const businessRequests = await this.prisma.businessChangeRequest.findMany(
      {},
    );
    let res = await Promise.all(
      businessRequests.map(async (request) => {
        if (request.logo) {
          const logoUrl = await this.mediaLib.getAssetFile(request.logo);
          return { ...request, logoUrl };
        }
        return request;
      }),
    );
    return res;
  }

  async approvedBusiness(query: GetBusinessQueryDto) {
    const page = Number(query.page);
    const pageSize = Number(query.pageSize);
    const priceFrom = Number(query.priceFrom);
    const priceTo = Number(query.priceTo);
    const categoryId = query.categoryId;
    const search = query.search?.trim();
    const whereQuery: any = { approved: true };
    const priceFilter: Record<string, number> = {};
    if (!isNaN(priceFrom)) {
      priceFilter.gte = priceFrom;
    }
    if (!isNaN(priceTo)) {
      priceFilter.lte = priceTo;
    }
    if (Object.keys(priceFilter).length > 0) {
      whereQuery.services = { some: { price: priceFilter } };
    }
    if (categoryId) {
      whereQuery.categories = { some: { id: categoryId } };
    }
    if (search) {
      whereQuery.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        {
          services: {
            some: { name: { contains: search, mode: 'insensitive' } },
          },
        },
      ];
    }
    const businesses = await this.prisma.business.findMany({
      skip: (page - 1) * pageSize,
      take: pageSize,
      where: whereQuery,
      include: { socialLinks: true },
    });

    return Promise.all(
      businesses.map(async (business) => {
        const logoUrl = business.logo
          ? await this.mediaLib.getAssetFile(business.logo)
          : null;
        const coverImageUrl = business.coverImage
          ? await this.mediaLib.getAssetFile(business.coverImage)
          : null;
        const publicUrl = business.slug
          ? `${this.getPublicDomainBaseUrl()}/${business.slug}`
          : null;
        return { ...business, logoUrl, coverImageUrl, publicUrl };
      }),
    );
  }

  async update(currentUser: any, dto: UpdateBusinessRequestDto) {
    const currentAdmin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    // Destructure to separate id from the data fields
    const { id, socialLinks, ...dataFields } = dto;

    const socialLinksData =
      socialLinks && socialLinks.length > 0
        ? socialLinks.map((link) => ({
            platform: link.platform,
            url: link.url,
          }))
        : undefined;

    const existing = await this.prisma.businessChangeRequest.findUnique({
      where: { businessId: currentAdmin.businessId },
    });

    if (existing) {
      return this.prisma.businessChangeRequest.update({
        where: { businessId: currentAdmin.businessId },
        data: {
          ...dataFields,
          socialLinks: socialLinksData,
        },
      });
    }

    return this.prisma.businessChangeRequest.create({
      data: {
        businessId: currentAdmin.businessId,
        ...dataFields,
        socialLinks: socialLinksData,
      },
    });
  }

  async findBySlug(slug: string) {
    const business = await this.prisma.business.findUnique({
      where: { slug, approved: true } as any,
      select: { id: true },
    });
    if (!business) return null;
    return this.findOne(business.id);
  }

  async findOne(id: string) {
    const business = await this.prisma.business.findUnique({
      where: { id },
      include: {
        services: {
          include: {
            resources: {
              select: {
                id: true,
                type: true,
                subType: true,
              },
            },
          },
        },
        branches: {
          include: {
            resources: {
              include: {
                services: {
                  include: {
                    resources: {
                      select: {
                        id: true,
                        type: true,
                        subType: true,
                      },
                    },
                  },
                },
              },
            },
            services: {
              include: {
                resources: {
                  select: {
                    id: true,
                    type: true,
                    subType: true,
                  },
                },
              },
            },
          },
        },
        socialLinks: true,
        reviews: { include: { user: true } },
      },
    });
    if (!business) return null;

    const logoUrl = business.logo
      ? await this.mediaLib.getAssetFile(business.logo)
      : null;
    const coverImageUrl = business.coverImage
      ? await this.mediaLib.getAssetFile(business.coverImage)
      : null;

    // Resolve branch gallery URLs
    const branchesWithUrls = await Promise.all(
      business.branches.map(async (branch) => {
        const galleryUrls = await Promise.all(
          branch.gallery.map((id) => this.mediaLib.getAssetFile(id)),
        );
        return {
          ...branch,
          galleryUrls,
          services: branch.services.map((service) =>
            this.attachPublicAssignmentIds(service),
          ),
          resources: branch.resources.map((resource) => ({
            ...resource,
            services: resource.services.map((service) =>
              this.attachPublicAssignmentIds(service),
            ),
          })),
        };
      }),
    );

    return {
      ...business,
      logoUrl,
      coverImageUrl,
      publicUrl: business.slug
        ? `${this.getPublicDomainBaseUrl()}/${business.slug}`
        : null,
      services: business.services.map((service) =>
        this.attachPublicAssignmentIds(service),
      ),
      branches: branchesWithUrls,
    };
  }

  /**
   * Get public-facing booking settings for a business.
   * Exposes only what the booking page needs to know.
   */
  async getPublicBookingSettings(businessId: string) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true, name: true, timezone: true },
    });
    if (!business) return null;

    const settings = await this.prisma.businessSettings.findUnique({
      where: { businessId },
    });

    const bookingPolicies = (settings?.bookingPolicies as any) || {};
    const schedulingSettings = (settings?.schedulingSettings as any) || {};
    const customerSettings = (settings?.customerSettings as any) || {};
    const paymentSettings = (settings?.paymentSettings as any) || {};
    const acceptedMethods =
      paymentSettings.acceptedPaymentMethods ?? paymentSettings.acceptedMethods ?? [];
    const depositRequired =
      paymentSettings.requireDeposit ?? paymentSettings.depositRequired ?? false;
    const taxPercentage =
      paymentSettings.taxRate ?? paymentSettings.taxPercentage ?? 0;
    const taxEnabled = paymentSettings.taxEnabled ?? taxPercentage > 0;

    return {
      businessId: business.id,
      businessName: business.name,
      timezone: business.timezone || 'Africa/Cairo',
      booking: {
        autoConfirmation: bookingPolicies.autoConfirmation ?? false,
        bookingLeadTime: bookingPolicies.bookingLeadTime ?? 0,
        maxAdvanceBooking: bookingPolicies.maxAdvanceBooking ?? 90,
        cancellationPolicy: bookingPolicies.cancellationPolicy ?? null,
        reschedulePolicy: bookingPolicies.reschedulePolicy ?? null,
      },
      scheduling: {
        defaultBookingDuration:
          schedulingSettings.defaultBookingDuration ?? 60,
        allowWalkIns: schedulingSettings.allowWalkIns ?? false,
        bufferTimeBetweenBookings:
          schedulingSettings.bufferTimeBetweenBookings ?? 0,
        overbookingType: schedulingSettings.overbookingType ?? 'percentage',
        overbookingFixedCount: schedulingSettings.overbookingFixedCount ?? 0,
        enableWaitlist: schedulingSettings.enableWaitlist ?? false,
      },
      customer: {
        guestCheckout: customerSettings.guestCheckout ?? true,
        requireEmail: customerSettings.requireEmail ?? false,
        requirePhone: customerSettings.requirePhone ?? false,
      },
      payment: {
        acceptedMethods,
        acceptedPaymentMethods: acceptedMethods,
        currency: paymentSettings.currency ?? 'EGP',
        depositRequired,
        requireDeposit: depositRequired,
        depositPercentage: paymentSettings.depositPercentage ?? 0,
        taxEnabled,
        taxPercentage,
        taxRate: taxPercentage,
        taxInclusive: paymentSettings.taxInclusive ?? false,
      },
    };
  }

  async completeOnboarding(
    currentUser: any,
    dto: CompleteOnboardingDto,
    idempotencyKey?: string,
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
      select: { businessId: true },
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const payload = dto || {};
    const payloadHash = createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
    const existingSettings = await this.prisma.businessSettings.findUnique({
      where: { businessId: admin.businessId },
      select: { customerSettings: true },
    });
    const currentCustomerSettings = this.asPlainObject(
      existingSettings?.customerSettings,
    );
    const onboardingIdempotency = this.asPlainObject(
      currentCustomerSettings.onboardingIdempotency,
    );

    if (idempotencyKey && onboardingIdempotency.key === idempotencyKey) {
      if (
        onboardingIdempotency.payloadHash &&
        onboardingIdempotency.payloadHash !== payloadHash
      ) {
        throw new ConflictException(
          'Idempotency-Key was already used with a different payload',
        );
      }
      if (onboardingIdempotency.response) {
        return {
          ...onboardingIdempotency.response,
          idempotencyReplay: true,
        };
      }
    }

    const completedAt = new Date().toISOString();
    const response = await this.prisma.$transaction(async (tx) => {
      const business = await tx.business.findUnique({
        where: { id: admin.businessId },
        select: { id: true, name: true, slug: true, timezone: true },
      });
      if (!business) {
        throw new NotFoundException('Business not found');
      }

      const branchRefMap = new Map<string, string>();
      const staffRefMap = new Map<string, string>();
      const serviceRefMap = new Map<string, string>();
      const roomRefMap = new Map<string, string>();
      const serviceBranchCache = new Map<string, Set<string>>();
      const staffBranchCache = new Map<string, string>();
      const roomBranchCache = new Map<string, string>();

      const resolveBranchId = async (ref: string, path: string) => {
        const mapped = branchRefMap.get(ref) || ref;
        const existing = await tx.branch.findFirst({
          where: { id: mapped, businessId: business.id },
          select: { id: true },
        });
        if (!existing) {
          throw this.onboardingValidationError(
            path,
            `Branch reference "${ref}" does not exist`,
          );
        }
        branchRefMap.set(ref, existing.id);
        return existing.id;
      };

      const resolveServiceId = async (ref: string, path: string) => {
        const mapped = serviceRefMap.get(ref) || ref;
        const existing = await tx.service.findFirst({
          where: { id: mapped, businessId: business.id },
          select: { id: true },
        });
        if (!existing) {
          throw this.onboardingValidationError(
            path,
            `Service reference "${ref}" does not exist`,
          );
        }
        serviceRefMap.set(ref, existing.id);
        return existing.id;
      };

      const resolveStaffId = async (ref: string, path: string) => {
        const mapped = staffRefMap.get(ref) || ref;
        const existing = await tx.resource.findFirst({
          where: {
            id: mapped,
            type: 'STAFF',
            branch: { businessId: business.id },
          },
          select: { id: true, branchId: true },
        });
        if (!existing) {
          throw this.onboardingValidationError(
            path,
            `Staff reference "${ref}" does not exist`,
          );
        }
        staffRefMap.set(ref, existing.id);
        staffBranchCache.set(existing.id, existing.branchId);
        return existing.id;
      };

      const resolveRoomId = async (ref: string, path: string) => {
        const mapped = roomRefMap.get(ref) || ref;
        const existing = await tx.resource.findFirst({
          where: {
            id: mapped,
            type: 'ASSET',
            subType: 'ROOM',
            branch: { businessId: business.id },
          },
          select: { id: true, branchId: true },
        });
        if (!existing) {
          throw this.onboardingValidationError(
            path,
            `Room reference "${ref}" does not exist`,
          );
        }
        roomRefMap.set(ref, existing.id);
        roomBranchCache.set(existing.id, existing.branchId);
        return existing.id;
      };

      const getServiceBranches = async (serviceId: string) => {
        const cached = serviceBranchCache.get(serviceId);
        if (cached) return cached;

        const service = await tx.service.findFirst({
          where: { id: serviceId, businessId: business.id },
          select: { branches: { select: { id: true } } },
        });
        if (!service) {
          throw this.onboardingValidationError(
            'services',
            `Service "${serviceId}" does not exist`,
          );
        }
        const branches = new Set(service.branches.map((branch) => branch.id));
        serviceBranchCache.set(serviceId, branches);
        return branches;
      };

      const profile = payload.businessProfile || {};
      if (profile.slug) {
        const slug = profile.slug.trim().toLowerCase();
        if (!slug) {
          throw this.onboardingValidationError(
            'businessProfile.slug',
            'Slug cannot be empty',
          );
        }
        const conflictingSlug = await tx.business.findFirst({
          where: {
            slug,
            id: { not: business.id },
          },
          select: { id: true },
        });
        if (conflictingSlug) {
          throw this.onboardingValidationError(
            'businessProfile.slug',
            'Slug is already taken',
          );
        }
      }

      if (Object.keys(profile).length > 0) {
        await tx.business.update({
          where: { id: business.id },
          data: {
            name: profile.name?.trim() || undefined,
            slug: profile.slug?.trim().toLowerCase() || undefined,
            description: profile.description?.trim() || undefined,
            timezone: profile.timezone?.trim() || undefined,
            phone: profile.phone?.trim() || undefined,
            website: profile.website?.trim() || undefined,
            email: profile.email?.trim() || undefined,
          },
        });
      }

      const branchResults: any[] = [];
      const branches = Array.isArray(payload.branches) ? payload.branches : [];
      for (let index = 0; index < branches.length; index++) {
        const branch = branches[index];
        const path = `branches[${index}]`;
        const branchName = branch.name?.trim();
        if (!branchName) {
          throw this.onboardingValidationError(
            `${path}.name`,
            'Branch name is required',
          );
        }

        const fullAddress =
          branch.formattedAddress?.trim() ||
          branch.address?.trim() ||
          [
            branch.addressLine1,
            branch.addressLine2,
            branch.city,
            branch.state,
            branch.postalCode,
            branch.country,
          ]
            .filter((value) => !!value)
            .join(', ')
            .trim() ||
          null;

        const existingBranch = branch.id
          ? await tx.branch.findFirst({
              where: { id: branch.id, businessId: business.id },
              select: { id: true },
            })
          : null;

        const branchData = {
          name: branchName,
          address: fullAddress,
          email: branch.email?.trim() || null,
          city: branch.city?.trim() || null,
          country: branch.country?.trim() || null,
          formattedAddress: branch.formattedAddress?.trim() || null,
          placeId: branch.placeId?.trim() || null,
          timezone: branch.timezone?.trim() || profile.timezone?.trim() || null,
          workingHours:
            branch.workingHours && typeof branch.workingHours === 'object'
              ? (branch.workingHours as any)
              : null,
          isActive: true,
          mobile: branch.phone?.trim() || null,
          latitude:
            branch.latitude !== undefined && branch.latitude !== null
              ? Number(branch.latitude)
              : null,
          longitude:
            branch.longitude !== undefined && branch.longitude !== null
              ? Number(branch.longitude)
              : null,
        };

        const savedBranch = existingBranch
          ? await tx.branch.update({
              where: { id: existingBranch.id },
              data: branchData,
            })
          : await tx.branch.create({
              data: {
                ...branchData,
                businessId: business.id,
              },
            });

        this.registerRef(branchRefMap, branch.id, savedBranch.id);
        this.registerRef(branchRefMap, branch.tempId, savedBranch.id);
        branchResults.push({
          ...savedBranch,
          sourceRef: branch.tempId || branch.id || null,
          isMainBranch: branch.isMainBranch === true,
        });
      }

      const roomResults: any[] = [];
      const pendingRoomServiceRefs: Array<{
        roomId: string;
        index: number;
        refs: string[];
      }> = [];
      const rooms = Array.isArray(payload.rooms) ? payload.rooms : [];
      for (let index = 0; index < rooms.length; index++) {
        const room = rooms[index];
        const path = `rooms[${index}]`;
        const roomName = room.name?.trim();
        if (!roomName) {
          throw this.onboardingValidationError(
            `${path}.name`,
            'Room name is required',
          );
        }

        const branchRef = room.branchRef || room.branchId;
        if (!branchRef) {
          throw this.onboardingValidationError(
            `${path}.branchRef`,
            'Room branch reference is required',
          );
        }
        const roomBranchId = await resolveBranchId(branchRef, `${path}.branchRef`);

        const roomServices = this.mergeRefArrays(room.serviceRefs, room.serviceIds);
        const existingRoom = room.id
          ? await tx.resource.findFirst({
              where: {
                id: room.id,
                type: 'ASSET',
                subType: 'ROOM',
                branch: { businessId: business.id },
              },
              select: { id: true },
            })
          : null;

        const roomData: any = {
          name: roomName,
          branchId: roomBranchId,
          type: 'ASSET',
          subType: 'ROOM',
          title: room.floor?.trim() || null,
          description: Array.isArray(room.amenities)
            ? room.amenities.filter(Boolean).join(', ')
            : null,
          maxConcurrent:
            room.capacity !== undefined && room.capacity !== null
              ? Math.max(1, Number(room.capacity))
              : 1,
          slotInterval: 30,
        };

        const savedRoom = existingRoom
          ? await tx.resource.update({
              where: { id: existingRoom.id },
              data: roomData,
              include: { services: { select: { id: true } } },
            })
          : await tx.resource.create({
              data: roomData,
              include: { services: { select: { id: true } } },
            });

        this.registerRef(roomRefMap, room.id, savedRoom.id);
        this.registerRef(roomRefMap, room.tempId, savedRoom.id);
        roomBranchCache.set(savedRoom.id, savedRoom.branchId);
        roomResults.push({
          ...savedRoom,
          sourceRef: room.tempId || room.id || null,
        });

        if (roomServices.length > 0) {
          pendingRoomServiceRefs.push({
            roomId: savedRoom.id,
            index,
            refs: roomServices,
          });
        }
      }

      const serviceResults: any[] = [];
      const pendingServiceResourceRefs: Array<{
        serviceId: string;
        index: number;
        staffRefs: string[];
        roomRefs: string[];
      }> = [];
      const services = Array.isArray(payload.services) ? payload.services : [];

      for (let index = 0; index < services.length; index++) {
        const service = services[index];
        const path = `services[${index}]`;
        const existingService = service.id
          ? await tx.service.findFirst({
              where: { id: service.id, businessId: business.id },
              select: { id: true, taxRate: true, customTaxRate: true },
            })
          : null;

        if (!existingService && !service.name?.trim()) {
          throw this.onboardingValidationError(
            `${path}.name`,
            'Service name is required',
          );
        }
        if (!existingService && (service.price === undefined || service.price === null)) {
          throw this.onboardingValidationError(
            `${path}.price`,
            'Service price is required',
          );
        }
        if (
          !existingService &&
          (service.duration === undefined || service.duration === null)
        ) {
          throw this.onboardingValidationError(
            `${path}.duration`,
            'Service duration is required',
          );
        }

        const branchRefs = this.mergeRefArrays(service.branchRefs, service.branchIds);
        const resolvedBranchIds =
          branchRefs.length > 0
            ? await Promise.all(
                branchRefs.map((ref, refIndex) =>
                  resolveBranchId(ref, `${path}.branchRefs[${refIndex}]`),
                ),
              )
            : [];

        const dedupedBranchIds = [...new Set(resolvedBranchIds)];
        const categoryRef = service.categoryRef || service.categoryId;
        const categoryId = await this.resolveOnboardingCategoryId(
          tx,
          categoryRef,
          `${path}.categoryRef`,
        );
        const taxRate = this.normalizeOnboardingTaxRate(
          service.taxRate,
          `${path}.taxRate`,
        );
        const finalTaxRate =
          taxRate === undefined ? existingService?.taxRate : taxRate;
        let customTaxRate: number | null | undefined = undefined;
        if (finalTaxRate === 'custom') {
          const rawCustomTax =
            service.customTaxRate !== undefined
              ? service.customTaxRate
              : existingService?.customTaxRate;
          if (rawCustomTax === undefined || rawCustomTax === null) {
            throw this.onboardingValidationError(
              `${path}.customTaxRate`,
              'customTaxRate is required when taxRate is custom',
            );
          }
          customTaxRate = this.normalizeOnboardingPercent(
            rawCustomTax,
            `${path}.customTaxRate`,
          );
        } else if (taxRate !== undefined || service.customTaxRate !== undefined) {
          customTaxRate = null;
        }

        const serviceData: any = {
          name: service.name?.trim() || undefined,
          description: service.description?.trim() || null,
          location: business.name,
          price:
            service.price !== undefined && service.price !== null
              ? Number(service.price)
              : undefined,
          duration:
            service.duration !== undefined && service.duration !== null
              ? Math.max(1, Number(service.duration))
              : undefined,
          color: service.color?.trim() || null,
          taxRate:
            taxRate === undefined ? undefined : taxRate === null ? null : taxRate,
          customTaxRate,
          depositPercentage:
            service.depositPercentage !== undefined &&
            service.depositPercentage !== null
              ? this.normalizeOnboardingPercent(
                  service.depositPercentage,
                  `${path}.depositPercentage`,
                )
              : undefined,
          variants:
            service.variants === undefined
              ? undefined
              : (service.variants as any),
        };

        if (existingService) {
          const updated = await tx.service.update({
            where: { id: existingService.id },
            data: {
              ...serviceData,
              ...(branchRefs.length > 0
                ? { branches: { set: dedupedBranchIds.map((id) => ({ id })) } }
                : {}),
              ...(categoryId
                ? { categories: { set: [{ id: categoryId }] } }
                : {}),
            },
            include: { branches: { select: { id: true } } },
          });
          this.registerRef(serviceRefMap, service.id, updated.id);
          this.registerRef(serviceRefMap, service.tempId, updated.id);
          serviceBranchCache.set(
            updated.id,
            new Set(updated.branches.map((branch) => branch.id)),
          );
          serviceResults.push({
            ...updated,
            sourceRef: service.tempId || service.id || null,
          });
        } else {
          const initialBranches =
            dedupedBranchIds.length > 0
              ? dedupedBranchIds
              : branchResults.map((branch) => branch.id);
          if (initialBranches.length === 0) {
            throw this.onboardingValidationError(
              `${path}.branchRefs`,
              'At least one branch is required for a new service',
            );
          }

          const created = await tx.service.create({
            data: {
              ...serviceData,
              businessId: business.id,
              branches: {
                connect: initialBranches.map((id) => ({ id })),
              },
              ...(categoryId
                ? { categories: { connect: [{ id: categoryId }] } }
                : {}),
            },
            include: { branches: { select: { id: true } } },
          });

          this.registerRef(serviceRefMap, service.id, created.id);
          this.registerRef(serviceRefMap, service.tempId, created.id);
          serviceBranchCache.set(
            created.id,
            new Set(created.branches.map((branch) => branch.id)),
          );
          serviceResults.push({
            ...created,
            sourceRef: service.tempId || service.id || null,
          });
        }

        const savedServiceId = serviceRefMap.get(service.tempId || '') ||
          serviceRefMap.get(service.id || '') ||
          existingService?.id ||
          serviceResults[serviceResults.length - 1].id;

        pendingServiceResourceRefs.push({
          serviceId: savedServiceId,
          index,
          staffRefs: this.mergeRefArrays(service.staffRefs, service.staffIds),
          roomRefs: this.mergeRefArrays(service.roomRefs, service.roomIds),
        });
      }

      const staffResults: any[] = [];
      const staff = Array.isArray(payload.staff) ? payload.staff : [];
      for (let index = 0; index < staff.length; index++) {
        const staffMember = staff[index];
        const path = `staff[${index}]`;

        const existingStaff = staffMember.id
          ? await tx.resource.findFirst({
              where: {
                id: staffMember.id,
                type: 'STAFF',
                branch: { businessId: business.id },
              },
              select: { id: true },
            })
          : null;

        if (!existingStaff && !staffMember.name?.trim()) {
          throw this.onboardingValidationError(
            `${path}.name`,
            'Staff name is required',
          );
        }

        const branchRefs = this.mergeRefArrays(
          staffMember.branchRefs,
          staffMember.branchIds,
        );
        const resolvedBranchIds =
          branchRefs.length > 0
            ? await Promise.all(
                branchRefs.map((ref, refIndex) =>
                  resolveBranchId(ref, `${path}.branchRefs[${refIndex}]`),
                ),
              )
            : [];
        const primaryBranchId = resolvedBranchIds[0];

        if (!existingStaff && !primaryBranchId) {
          throw this.onboardingValidationError(
            `${path}.branchRefs`,
            'At least one branch is required for a new staff member',
          );
        }

        const bookingMode = this.normalizeOnboardingBookingMode(
          staffMember.bookingMode,
          `${path}.bookingMode`,
        );
        const serviceRefs = this.mergeRefArrays(
          staffMember.serviceRefs,
          staffMember.serviceIds,
        );
        const resolvedServiceIds =
          serviceRefs.length > 0
            ? await Promise.all(
                serviceRefs.map((ref, refIndex) =>
                  resolveServiceId(ref, `${path}.serviceRefs[${refIndex}]`),
                ),
              )
            : [];

        for (const serviceId of resolvedServiceIds) {
          const branchesForService = await getServiceBranches(serviceId);
          const targetBranchId = primaryBranchId || branchesForService.values().next().value;
          if (targetBranchId && !branchesForService.has(targetBranchId)) {
            throw this.onboardingValidationError(
              `${path}.serviceRefs`,
              `Service "${serviceId}" is not assigned to staff branch "${targetBranchId}"`,
            );
          }
        }

        const savedStaff = existingStaff
          ? await tx.resource.update({
              where: { id: existingStaff.id },
              data: {
                name: staffMember.name?.trim() || undefined,
                title: staffMember.role?.trim() || null,
                mobile: staffMember.phone?.trim() || null,
                email: staffMember.email?.trim() || null,
                color: staffMember.color?.trim() || null,
                ...(primaryBranchId ? { branchId: primaryBranchId } : {}),
                ...(bookingMode ? { bookingMode } : {}),
                ...(serviceRefs.length > 0
                  ? {
                      services: {
                        set: [...new Set(resolvedServiceIds)].map((id) => ({ id })),
                      },
                    }
                  : {}),
              },
              include: { services: { select: { id: true } } },
            })
          : await tx.resource.create({
              data: {
                name: staffMember.name.trim(),
                title: staffMember.role?.trim() || null,
                type: 'STAFF',
                bookingMode: bookingMode || 'DYNAMIC',
                mobile: staffMember.phone?.trim() || null,
                email: staffMember.email?.trim() || null,
                color: staffMember.color?.trim() || null,
                maxConcurrent: 1,
                slotInterval: 30,
                branchId: primaryBranchId,
                ...(resolvedServiceIds.length > 0
                  ? {
                      services: {
                        connect: [...new Set(resolvedServiceIds)].map((id) => ({
                          id,
                        })),
                      },
                    }
                  : {}),
              },
              include: { services: { select: { id: true } } },
            });

        this.registerRef(staffRefMap, staffMember.id, savedStaff.id);
        this.registerRef(staffRefMap, staffMember.tempId, savedStaff.id);
        staffBranchCache.set(savedStaff.id, savedStaff.branchId);
        staffResults.push({
          ...savedStaff,
          sourceRef: staffMember.tempId || staffMember.id || null,
        });

        if (staffMember.workingHours && typeof staffMember.workingHours === 'object') {
          const staffSchedules = this.buildResourceWorkingHours(
            staffMember.workingHours,
            `${path}.workingHours`,
          );
          await tx.schedule.deleteMany({
            where: { resourceId: savedStaff.id },
          });
          if (staffSchedules.length > 0) {
            await tx.schedule.createMany({
              data: staffSchedules.map((item) => ({
                ...item,
                resourceId: savedStaff.id,
                branchId: null,
              })),
            });
          }
        }
      }

      for (const pendingRoom of pendingRoomServiceRefs) {
        const serviceIds = await Promise.all(
          pendingRoom.refs.map((ref, refIndex) =>
            resolveServiceId(
              ref,
              `rooms[${pendingRoom.index}].serviceRefs[${refIndex}]`,
            ),
          ),
        );
        const dedupedServices = [...new Set(serviceIds)];
        const roomBranchId = roomBranchCache.get(pendingRoom.roomId);
        for (const serviceId of dedupedServices) {
          if (!roomBranchId) continue;
          const branchesForService = await getServiceBranches(serviceId);
          if (!branchesForService.has(roomBranchId)) {
            throw this.onboardingValidationError(
              `rooms[${pendingRoom.index}].serviceRefs`,
              `Service "${serviceId}" is not available in room branch "${roomBranchId}"`,
            );
          }
        }
        await tx.resource.update({
          where: { id: pendingRoom.roomId },
          data: {
            services: {
              set: dedupedServices.map((id) => ({ id })),
            },
          },
        });
      }

      for (const pendingService of pendingServiceResourceRefs) {
        const staffIds =
          pendingService.staffRefs.length > 0
            ? await Promise.all(
                pendingService.staffRefs.map((ref, refIndex) =>
                  resolveStaffId(
                    ref,
                    `services[${pendingService.index}].staffRefs[${refIndex}]`,
                  ),
                ),
              )
            : [];
        const roomIds =
          pendingService.roomRefs.length > 0
            ? await Promise.all(
                pendingService.roomRefs.map((ref, refIndex) =>
                  resolveRoomId(
                    ref,
                    `services[${pendingService.index}].roomRefs[${refIndex}]`,
                  ),
                ),
              )
            : [];

        const serviceBranches = await getServiceBranches(pendingService.serviceId);
        for (const staffId of staffIds) {
          const branchId = staffBranchCache.get(staffId);
          if (branchId && !serviceBranches.has(branchId)) {
            throw this.onboardingValidationError(
              `services[${pendingService.index}].staffRefs`,
              `Staff "${staffId}" belongs to branch "${branchId}" which is not assigned to this service`,
            );
          }
        }

        for (const roomId of roomIds) {
          const branchId = roomBranchCache.get(roomId);
          if (branchId && !serviceBranches.has(branchId)) {
            throw this.onboardingValidationError(
              `services[${pendingService.index}].roomRefs`,
              `Room "${roomId}" belongs to branch "${branchId}" which is not assigned to this service`,
            );
          }
        }

        const resourceIds = [...new Set([...staffIds, ...roomIds])];
        if (
          pendingService.staffRefs.length > 0 ||
          pendingService.roomRefs.length > 0
        ) {
          await tx.service.update({
            where: { id: pendingService.serviceId },
            data: {
              resources: {
                set: resourceIds.map((id) => ({ id })),
              },
            },
          });
        }
      }

      if (payload.workingHours && typeof payload.workingHours === 'object') {
        const businessSchedules = this.buildBusinessWorkingHours(
          payload.workingHours,
          'workingHours',
        );
        const targetBranchIds =
          branchResults.length > 0
            ? branchResults.map((branch) => branch.id)
            : (
                await tx.branch.findMany({
                  where: { businessId: business.id },
                  select: { id: true },
                })
              ).map((branch) => branch.id);

        for (const branchId of targetBranchIds) {
          await tx.schedule.deleteMany({
            where: { branchId, resourceId: null },
          });
          if (businessSchedules.length > 0) {
            await tx.schedule.createMany({
              data: businessSchedules.map((item) => ({
                ...item,
                branchId,
                resourceId: null,
              })),
            });
          }
        }
      }

      const settings = await tx.businessSettings.findUnique({
        where: { businessId: business.id },
        select: { customerSettings: true },
      });
      const existingCustomerSettings = this.asPlainObject(
        settings?.customerSettings,
      );
      const legal = this.asPlainObject(existingCustomerSettings.legal);
      const nextCustomerSettings: Record<string, any> = {
        ...existingCustomerSettings,
        legal: {
          ...legal,
          ...(payload.legal || {}),
        },
        onboarding: {
          ...(this.asPlainObject(existingCustomerSettings.onboarding) || {}),
          completed: true,
          completedAt,
        },
      };

      if (profile.acceptsOnlineBooking !== undefined) {
        nextCustomerSettings.acceptsOnlineBooking =
          profile.acceptsOnlineBooking === true;
      }
      if (profile.mobileOnly !== undefined) {
        nextCustomerSettings.mobileOnly = profile.mobileOnly === true;
      }

      const result = {
        businessId: business.id,
        completedAt,
        mapping: {
          branches: Object.fromEntries(branchRefMap),
          staff: Object.fromEntries(staffRefMap),
          services: Object.fromEntries(serviceRefMap),
          rooms: Object.fromEntries(roomRefMap),
        },
        entities: {
          branches: branchResults,
          staff: staffResults,
          services: serviceResults,
          rooms: roomResults,
        },
      };

      if (idempotencyKey) {
        nextCustomerSettings.onboardingIdempotency = {
          key: idempotencyKey,
          payloadHash,
          savedAt: completedAt,
          response: JSON.parse(JSON.stringify(result)),
        };
      }

      await tx.businessSettings.upsert({
        where: { businessId: business.id },
        create: {
          businessId: business.id,
          customerSettings: nextCustomerSettings,
        },
        update: {
          customerSettings: nextCustomerSettings,
        },
      });

      return result;
    });

    return response;
  }

  private onboardingValidationError(path: string, message: string) {
    return new BadRequestException({
      message: 'Onboarding validation failed',
      errors: [{ path, message }],
    });
  }

  private asPlainObject(value: any): Record<string, any> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? { ...value }
      : {};
  }

  private registerRef(map: Map<string, string>, source: string | undefined, id: string) {
    if (!source || source === id) return;
    map.set(source, id);
  }

  private mergeRefArrays(refs?: string[], ids?: string[]) {
    const merged = [...(refs || []), ...(ids || [])].filter(
      (value) => typeof value === 'string' && value.trim().length > 0,
    );
    return [...new Set(merged.map((value) => value.trim()))];
  }

  private normalizeOnboardingBookingMode(value: any, path: string) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    const normalized = String(value).trim().toUpperCase();
    if (normalized !== 'STATIC' && normalized !== 'DYNAMIC') {
      throw this.onboardingValidationError(
        path,
        'bookingMode must be STATIC or DYNAMIC',
      );
    }
    return normalized;
  }

  private normalizeOnboardingTaxRate(value: any, path: string) {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;

    const normalized = String(value).trim().toLowerCase();
    if (['5', '10', '12', '15', '20', 'custom'].includes(normalized)) {
      return normalized;
    }
    throw this.onboardingValidationError(
      path,
      "taxRate must be one of '5', '10', '12', '15', '20', or 'custom'",
    );
  }

  private normalizeOnboardingPercent(value: any, path: string) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      throw this.onboardingValidationError(path, 'Value must be between 0 and 100');
    }
    return parsed;
  }

  private async resolveOnboardingCategoryId(
    tx: any,
    reference: string | undefined,
    path: string,
  ) {
    if (!reference) return undefined;
    const trimmed = reference.trim();
    if (!trimmed) return undefined;

    const mappedName = this.onboardingCategoryRefMap[trimmed];
    if (mappedName) {
      const category = await tx.category.upsert({
        where: { name: mappedName },
        create: { name: mappedName },
        update: {},
        select: { id: true },
      });
      return category.id;
    }

    const byId = await tx.category.findUnique({
      where: { id: trimmed },
      select: { id: true },
    });
    if (byId) {
      return byId.id;
    }

    throw this.onboardingValidationError(
      path,
      `Category reference "${reference}" does not exist`,
    );
  }

  private buildBusinessWorkingHours(workingHours: Record<string, any>, path: string) {
    const rows: Array<{ dayOfWeek: number; startTime: string; endTime: string }> = [];
    for (const [day, value] of Object.entries(workingHours || {})) {
      const dayOfWeek = this.resolveOnboardingDayIndex(day);
      if (dayOfWeek === null) {
        throw this.onboardingValidationError(
          `${path}.${day}`,
          `Unsupported day key "${day}"`,
        );
      }
      if (!value || typeof value !== 'object' || value.isOpen === false) {
        continue;
      }
      const open = String((value as any).open || '').trim();
      const close = String((value as any).close || '').trim();
      if (!this.isValidTimeString(open) || !this.isValidTimeString(close)) {
        throw this.onboardingValidationError(
          `${path}.${day}`,
          'open and close must be in HH:mm format',
        );
      }
      rows.push({
        dayOfWeek,
        startTime: open,
        endTime: close,
      });
    }
    return rows;
  }

  private buildResourceWorkingHours(workingHours: Record<string, any>, path: string) {
    const rows: Array<{ dayOfWeek: number; startTime: string; endTime: string }> = [];
    for (const [day, value] of Object.entries(workingHours || {})) {
      const dayOfWeek = this.resolveOnboardingDayIndex(day);
      if (dayOfWeek === null) {
        throw this.onboardingValidationError(
          `${path}.${day}`,
          `Unsupported day key "${day}"`,
        );
      }
      if (!value || typeof value !== 'object' || (value as any).isWorking === false) {
        continue;
      }

      const shifts = Array.isArray((value as any).shifts) ? (value as any).shifts : [];
      if (shifts.length === 0) continue;

      for (let index = 0; index < shifts.length; index++) {
        const shift = shifts[index];
        const start = String(shift?.start || '').trim();
        const end = String(shift?.end || '').trim();
        if (!this.isValidTimeString(start) || !this.isValidTimeString(end)) {
          throw this.onboardingValidationError(
            `${path}.${day}.shifts[${index}]`,
            'start and end must be in HH:mm format',
          );
        }
        rows.push({
          dayOfWeek,
          startTime: start,
          endTime: end,
        });
      }
    }
    return rows;
  }

  private resolveOnboardingDayIndex(day: string): number | null {
    if (!day) return null;
    const normalized = day.trim().toLowerCase();
    if (normalized in this.onboardingDayMap) {
      return this.onboardingDayMap[normalized];
    }
    if (/^[0-6]$/.test(normalized)) {
      return Number(normalized);
    }
    return null;
  }

  private isValidTimeString(value: string) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }
}
