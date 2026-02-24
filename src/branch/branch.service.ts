import { Injectable } from '@nestjs/common';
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
        services: { connect: serviceIds?.map((id) => ({ id })) || [] },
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
        
        return { ...branch, galleryUrls };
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
        services: { set: serviceIds?.map((id) => ({ id })) || [] },
      },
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
