import { Injectable, NotFoundException } from '@nestjs/common';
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

  async create(dto: CreateServiceDto, currentUser: any) {
    const currentAdmin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    const { categoryIds, branchIds, resourceRequirements, ...serviceData } = dto;
    
    return this.prisma.service.create({
      data: {
        ...serviceData,
        businessId: currentAdmin.businessId,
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
    const { id, categoryIds, branchIds, resourceRequirements, ...serviceData } = dto;

    // Handle resource requirements update
    if (resourceRequirements !== undefined) {
      // Delete existing requirements and create new ones
      await this.prisma.serviceResourceRequirement.deleteMany({
        where: { serviceId: id },
      });
    }

    return this.prisma.service.update({
      where: { id, businessId: currentAdmin.businessId },
      data: {
        ...serviceData,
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
    return this.prisma.service.delete({
      where: { id, businessId: currentAdmin.businessId },
    });
  }
}
