import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import { CreateBusinessDto } from 'src/dto/business/create-business';
import { AuthHelperService } from 'src/auth/helper/helper.service';
import { ApprovalBusinessDto } from 'src/dto/business/approve-business';
import { UpdateBusinessRequestDto } from 'src/dto/business/update-business.dto';
import { GetBusinessQueryDto } from 'src/dto/business/get-business-query';
import { MediaLibService } from 'src/media-lib/media-lib.service';
import { MailService } from 'src/mail/mail.service';

@Injectable()
export class BusinessService {
  constructor(
    private prisma: PrismaService,
    private helperAuth: AuthHelperService,
    private mediaLib: MediaLibService,
    private mailService: MailService
  ) {}

  async createWithOwner(dto: CreateBusinessDto) {
    const hashedPassword = await bcrypt.hash(dto.owner.password, 10);
    const { code, expiry } = this.helperAuth.generateVerificationCode();
    this.mailService.sendOtpEmail(dto.email, {
      name: dto.name,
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
        return { ...business, logoUrl, coverImageUrl };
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
        services: true,
        branches: {
          include: { resources: { include: { services: true } }, services: true },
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
        return { ...branch, galleryUrls };
      }),
    );

    return {
      ...business,
      logoUrl,
      coverImageUrl,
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
      },
      customer: {
        guestCheckout: customerSettings.guestCheckout ?? true,
        requireEmail: customerSettings.requireEmail ?? false,
        requirePhone: customerSettings.requirePhone ?? false,
      },
      payment: {
        acceptedMethods: paymentSettings.acceptedMethods ?? [],
        currency: paymentSettings.currency ?? 'EGP',
        depositRequired: paymentSettings.depositRequired ?? false,
        depositPercentage: paymentSettings.depositPercentage ?? 0,
        taxEnabled: paymentSettings.taxEnabled ?? false,
        taxPercentage: paymentSettings.taxPercentage ?? 0,
      },
    };
  }
}
