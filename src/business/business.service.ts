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
        email: request.email ?? undefined,
        description: request.description ?? undefined,
        logo: request.logo ?? undefined,
        coverImage: request.coverImage ?? undefined,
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

    const existing = await this.prisma.businessChangeRequest.findUnique({
      where: { businessId: currentAdmin.businessId },
    });

    if (existing) {
      return this.prisma.businessChangeRequest.update({
        where: { businessId: currentAdmin.businessId },
        data: {
          ...dto,
          socialLinks:
            dto.socialLinks && dto.socialLinks.length > 0
              ? dto.socialLinks.map((link) => ({
                  platform: link.platform,
                  url: link.url,
                }))
              : undefined,
        },
      });
    }

    return this.prisma.businessChangeRequest.create({
      data: {
        businessId: currentAdmin.businessId,
        ...dto,
        socialLinks:
          dto.socialLinks && dto.socialLinks.length > 0
            ? dto.socialLinks.map((link) => ({
                platform: link.platform,
                url: link.url,
              }))
            : undefined,
      },
    });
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
}
