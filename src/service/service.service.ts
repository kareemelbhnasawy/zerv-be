import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto } from 'src/dto/service/create-service.dto';
import { UpdateServiceDto } from 'src/dto/service/update-service.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

@Injectable()
export class ServiceService {
  constructor(
    private prisma: PrismaService,
    private mediaLib: MediaLibService,
  ) {}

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
      include: { categories: true, branches: true, resourceRequirements: true },
    });
    const res = await Promise.all(
      services.map(async (service) => {
        const galleryUrls = await Promise.all(
          service.gallery.map(
            async (gall) => await this.mediaLib.getAssetFile(gall),
          ),
        );
        return { ...service, galleryUrls };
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
        resourceRequirements: true,
      },
    });
    if (!service) throw new NotFoundException('Service not found');

    const galleryUrls = await Promise.all(
      service.gallery.map(
        async (gall) => await this.mediaLib.getAssetFile(gall),
      ),
    );
    return { ...service, galleryUrls };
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
      },
    });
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
