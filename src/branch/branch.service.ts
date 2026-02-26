import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBranchDto } from 'src/dto/branch/create-branch.dto';
import { UpdateBranchDto } from 'src/dto/branch/update-branch.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

@Injectable()
export class BranchService {
  constructor(
    private prisma: PrismaService,
    private mediaLib: MediaLibService,
  ) {}

  async create(dto: CreateBranchDto, currentUser: any) {
    const admin = await this.prisma.admin.findFirst({
      where: { id: currentUser.id },
    });
    const { serviceIds, ...branchData } = dto;
    return this.prisma.branch.create({
      data: {
        ...branchData,
        services: serviceIds
          ? { connect: serviceIds.map((id) => ({ id })) }
          : undefined,
        businessId: admin.businessId,
      },
      include: { services: true, resources: true },
    });
  }

  async findAll(currentUser: any) {
    const admin = await this.prisma.admin.findFirst({
      where: { id: currentUser.id },
    });
    const branches = await this.prisma.branch.findMany({
      where: { businessId: admin.businessId },
      include: { services: true, resources: true },
    });
    let res = await Promise.all(
      branches.map(async (branch) => {
        const galleryUrls = await Promise.all(
          branch.gallery.map(
            async (gall) => await this.mediaLib.getAssetFile(gall),
          ),
        );
        
        return {
          ...branch,
          galleryUrls,
          staffIds: branch.resources
            .filter((resource) => resource.type === 'STAFF')
            .map((resource) => resource.id),
        };
      }),
    );
    return res;
  }

  async update(dto: UpdateBranchDto, currentUser: any) {
    const admin = await this.prisma.admin.findFirst({
      where: { id: currentUser.id },
    });
    const { serviceIds, ...branchData } = dto;
    return this.prisma.branch.update({
      where: { id: dto.id, businessId: admin.businessId },
      data: {
        ...branchData,
        services: serviceIds
          ? { set: serviceIds.map((id) => ({ id })) }
          : undefined,
      },
      include: { services: true, resources: true },
    });
  }

  async updateStatus(id: string, isActive: boolean, currentUser: any) {
    const admin = await this.prisma.admin.findFirst({
      where: { id: currentUser.id },
      select: { businessId: true },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const branch = await this.prisma.branch.findFirst({
      where: { id, businessId: admin.businessId },
      select: { id: true, isActive: true },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    if (branch.isActive && !isActive) {
      const activeCount = await this.prisma.branch.count({
        where: {
          businessId: admin.businessId,
          isActive: true,
          id: { not: id },
        },
      });
      if (activeCount === 0) {
        throw new BadRequestException(
          'Cannot deactivate the last active branch',
        );
      }
    }

    return this.prisma.branch.update({
      where: { id },
      data: { isActive },
      include: { services: true, resources: true },
    });
  }

  async remove(id: string, currentUser: any) {
    const admin = await this.prisma.admin.findFirst({
      where: { id: currentUser.id },
    });
    return this.prisma.branch.delete({
      where: { id, businessId: admin.businessId },
    });
  }
}
