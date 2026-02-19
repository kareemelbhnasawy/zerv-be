import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateCommissionDto } from './dto/create-commission.dto';

@Injectable()
export class CommissionsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateCommissionDto) {
    // Validate staff exists
    const staff = await this.prisma.resource.findUnique({
      where: { id: dto.staffId },
    });
    if (!staff) throw new NotFoundException('Staff not found');

    return this.prisma.commission.create({
      data: {
        staffId: dto.staffId,
        type: dto.type,
        value: dto.value,
        scope: dto.scope,
        scopeId: dto.scopeId,
      },
    });
  }

  async findAll(staffId?: string) {
    const where = staffId ? { staffId } : {};
    return this.prisma.commission.findMany({
      where,
      include: { staff: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(id: string, data: Partial<CreateCommissionDto>) {
    const commission = await this.prisma.commission.findUnique({
      where: { id },
    });
    if (!commission) throw new NotFoundException('Commission not found');

    return this.prisma.commission.update({
      where: { id },
      data: {
        ...(data.staffId && { staffId: data.staffId }),
        ...(data.type && { type: data.type }),
        ...(data.value !== undefined && { value: data.value }),
        ...(data.scope && { scope: data.scope }),
        ...(data.scopeId !== undefined && { scopeId: data.scopeId }),
      },
      include: { staff: true },
    });
  }

  async remove(id: string) {
    const commission = await this.prisma.commission.findUnique({
      where: { id },
    });
    if (!commission) throw new NotFoundException('Commission not found');

    return this.prisma.commission.delete({
      where: { id },
    });
  }
}
