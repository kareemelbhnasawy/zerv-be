import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto } from 'src/dto/service/create-service.dto';
import { UpdateServiceDto } from 'src/dto/service/update-service.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';
import { CreateServiceAddonDto } from 'src/dto/service/create-service-addon.dto';
import { UpdateServiceAddonDto } from 'src/dto/service/update-service-addon.dto';

@Injectable()
export class ServiceService {
  constructor(
    private prisma: PrismaService,
    private mediaLib: MediaLibService,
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

  private normalizeTaxRate(value: any): string | null {
    if (value === null || value === '') {
      return null;
    }

    const normalized = String(value).trim().toLowerCase();
    if (!normalized) {
      return null;
    }

    if (['5', '10', '12', '15', '20', 'custom'].includes(normalized)) {
      return normalized;
    }

    throw new BadRequestException(
      "taxRate must be one of '5', '10', '12', '15', '20', or 'custom'",
    );
  }

  private normalizeCustomTaxRate(value: any): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      throw new BadRequestException('customTaxRate must be a number between 0 and 100');
    }
    return parsed;
  }

  async create(dto: CreateServiceDto, currentUser: any) {
    const currentAdmin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    const {
      categoryIds,
      branchIds,
      resourceRequirements,
      variants,
      ...serviceData
    } = dto;

    const normalizedTaxRate =
      serviceData.taxRate === undefined
        ? null
        : this.normalizeTaxRate(serviceData.taxRate);
    let normalizedCustomTaxRate: number | null = null;
    if (normalizedTaxRate === 'custom') {
      if (serviceData.customTaxRate === undefined) {
        throw new BadRequestException(
          'customTaxRate is required when taxRate is custom',
        );
      }
      normalizedCustomTaxRate = this.normalizeCustomTaxRate(
        serviceData.customTaxRate,
      );
    }

    return this.prisma.service.create({
      data: {
        ...serviceData,
        taxRate: normalizedTaxRate,
        customTaxRate: normalizedCustomTaxRate,
        variants: variants as any,
        business: { connect: { id: currentAdmin.businessId } },
        categories: categoryIds
          ? { connect: categoryIds.map((id) => ({ id })) }
          : undefined,
        branches: branchIds
          ? { connect: branchIds.map((id) => ({ id })) }
          : undefined,
        resourceRequirements: resourceRequirements
          ? {
              create: resourceRequirements.map((req) => ({
                subType: req.subType,
                quantity: req.quantity ?? 1,
              })),
            }
          : undefined,
      },
      include: {
        categories: true,
        branches: true,
        resourceRequirements: true,
      },
    });
  }

  async findAll() {
    const services = await this.prisma.service.findMany({
      include: {
        categories: true,
        branches: true,
        resources: {
          select: {
            id: true,
            type: true,
            subType: true,
          },
        },
        resourceRequirements: true,
        addons: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    const res = await Promise.all(
      services.map(async (service) => {
        const galleryUrls = await Promise.all(
          service.gallery.map(
            async (gall) => await this.mediaLib.getAssetFile(gall),
          ),
        );
        return {
          ...this.attachPublicAssignmentIds(service),
          galleryUrls,
        };
      }),
    );
    return res;
  }

  async findOne(id: string) {
    const service = await this.prisma.service.findUnique({
      where: { id },
      include: {
        categories: true,
        branches: true,
        business: true,
        resources: {
          select: {
            id: true,
            type: true,
            subType: true,
          },
        },
        resourceRequirements: true,
        addons: {
          where: { isActive: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!service) throw new NotFoundException('Service not found');

    const galleryUrls = await Promise.all(
      service.gallery.map(
        async (gall) => await this.mediaLib.getAssetFile(gall),
      ),
    );
    return {
      ...this.attachPublicAssignmentIds(service),
      galleryUrls,
    };
  }

  async update(dto: UpdateServiceDto, currentUser: any) {
    const currentAdmin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    const {
      id,
      categoryIds,
      branchIds,
      resourceRequirements,
      variants,
      ...serviceData
    } = dto;

    const existingService = await this.prisma.service.findFirst({
      where: { id, businessId: currentAdmin.businessId },
      select: { id: true, taxRate: true, customTaxRate: true },
    });
    if (!existingService) {
      throw new NotFoundException('Service not found');
    }

    if (serviceData.taxRate !== undefined || serviceData.customTaxRate !== undefined) {
      const finalTaxRate =
        serviceData.taxRate !== undefined
          ? this.normalizeTaxRate(serviceData.taxRate)
          : existingService.taxRate;

      let finalCustomTaxRate = existingService.customTaxRate;
      if (finalTaxRate === 'custom') {
        if (serviceData.customTaxRate !== undefined) {
          finalCustomTaxRate = this.normalizeCustomTaxRate(serviceData.customTaxRate);
        }
        if (finalCustomTaxRate === null || finalCustomTaxRate === undefined) {
          throw new BadRequestException(
            'customTaxRate is required when taxRate is custom',
          );
        }
      } else {
        finalCustomTaxRate = null;
      }

      serviceData.taxRate = finalTaxRate;
      serviceData.customTaxRate = finalCustomTaxRate;
    }

    // Handle resource requirements update
    if (resourceRequirements !== undefined) {
      // Delete existing requirements and create new ones
      await this.prisma.serviceResourceRequirement.deleteMany({
        where: { serviceId: id },
      });
    }

    return this.prisma.service.update({
      where: { id },
      data: {
        ...serviceData,
        variants: variants === undefined ? undefined : (variants as any),
        categories: categoryIds
          ? { set: categoryIds.map((id) => ({ id })) }
          : undefined,
        branches: branchIds
          ? { connect: branchIds.map((id) => ({ id })) }
          : undefined,
        resourceRequirements: resourceRequirements
          ? {
              create: resourceRequirements.map((req) => ({
                subType: req.subType,
                quantity: req.quantity ?? 1,
              })),
            }
          : undefined,
      },
      include: {
        categories: true,
        business: true,
        branches: true,
        resourceRequirements: true,
        addons: true,
      },
    });
  }

  async listAddons(serviceId: string, options?: { includeInactive?: boolean }) {
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      select: { id: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    return this.prisma.serviceAddon.findMany({
      where: {
        serviceId,
        ...(options?.includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    });
  }

  async createAddon(
    serviceId: string,
    dto: CreateServiceAddonDto,
    currentUser: any,
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
      select: { businessId: true },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, businessId: admin.businessId },
      select: { id: true },
    });
    if (!service) {
      throw new NotFoundException(
        'Service not found or does not belong to your business',
      );
    }

    return this.prisma.serviceAddon.create({
      data: {
        serviceId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        price: Number(dto.price),
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateAddon(addonId: string, dto: UpdateServiceAddonDto, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
      select: { businessId: true },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const addon = await this.prisma.serviceAddon.findFirst({
      where: {
        id: addonId,
        service: { businessId: admin.businessId },
      },
      select: { id: true },
    });
    if (!addon) {
      throw new NotFoundException('Addon not found');
    }

    return this.prisma.serviceAddon.update({
      where: { id: addonId },
      data: {
        name: dto.name?.trim(),
        description:
          dto.description !== undefined ? dto.description?.trim() || null : undefined,
        price: dto.price !== undefined ? Number(dto.price) : undefined,
        isActive: dto.isActive,
      },
    });
  }

  async removeAddon(addonId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
      select: { businessId: true },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const addon = await this.prisma.serviceAddon.findFirst({
      where: {
        id: addonId,
        service: { businessId: admin.businessId },
      },
      select: { id: true },
    });
    if (!addon) {
      throw new NotFoundException('Addon not found');
    }

    await this.prisma.serviceAddon.delete({
      where: { id: addonId },
    });

    return { message: 'Addon deleted successfully' };
  }

  async remove(id: string, currentUser: any) {
    const currentAdmin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const existingService = await this.prisma.service.findFirst({
      where: { id, businessId: currentAdmin.businessId },
      select: { id: true },
    });
    if (!existingService) {
      throw new NotFoundException('Service not found');
    }

    return this.prisma.service.delete({
      where: { id },
    });
  }
}
