import { Injectable, NotFoundException } from '@nestjs/common';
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

  async update(dto: UpdateAssetDto, currentUser: any) {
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

    const { id, serviceIds, ...assetData } = dto;
    return this.prisma.resource.update({
      where: { id },
      data: {
        ...assetData,
        services: serviceIds
          ? {
              set: serviceIds.map((id) => ({ id })),
            }
          : undefined,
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
}
