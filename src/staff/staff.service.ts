import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto } from 'src/dto/staff/create-staff.dto';
import { UpdateStaffDto } from 'src/dto/staff/update-staff.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

@Injectable()
export class StaffService {
  constructor(
    private prisma: PrismaService,
    private mediaLib: MediaLibService,
  ) {}

  async create(dto: CreateStaffDto, currentUser: any) {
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
        title: dto.title,
        type: 'STAFF',
        maxConcurrent: 1,
        mobile: dto.mobile,
        email: dto.email,
        branchId: dto.branchId,
        profilePhoto: dto.profilePhoto,
        color: dto.color,
        description: dto.description,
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
    const staff = await this.prisma.resource.findMany({
      where: {
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
      include: { services: true, branch: true },
    });
    const res = await Promise.all(
      staff.map(async (sta) => {
        if (sta.profilePhoto) {
          const profilePhotoUrl = await this.mediaLib.getAssetFile(
            sta.profilePhoto,
          );
          return { ...sta, profilePhotoUrl };
        }
        return sta;
      }),
    );
    return res;
  }

  async findOne(id: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    const staff = await this.prisma.resource.findFirst({
      where: {
        id,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
      include: { services: true, branch: true, schedules: true, breaks: true },
    });
    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }
    if (staff.profilePhoto) {
      const profilePhotoUrl = await this.mediaLib.getAssetFile(
        staff.profilePhoto,
      );
      return { ...staff, profilePhotoUrl };
    }
    return staff;
  }

  async update(dto: UpdateStaffDto, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    const existingStaff = await this.prisma.resource.findFirst({
      where: {
        id: dto.id,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
    });
    if (!existingStaff) {
      throw new NotFoundException(
        'Staff not found or does not belong to your business',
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

    const { id, serviceIds, ...staffData } = dto;
    return this.prisma.resource.update({
      where: { id },
      data: {
        ...staffData,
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
    const staff = await this.prisma.resource.findFirst({
      where: {
        id,
        type: 'STAFF',
        branch: { businessId: admin.businessId },
      },
    });
    if (!staff) {
      throw new NotFoundException(
        'Staff not found or does not belong to your business',
      );
    }
    await this.prisma.resource.delete({
      where: { id },
    });
    return { message: 'Staff member deleted successfully' };
  }
}
