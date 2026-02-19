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
