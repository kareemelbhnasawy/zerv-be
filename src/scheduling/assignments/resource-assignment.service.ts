import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateResourceAssignmentDto } from './dto/create-assignment.dto';

@Injectable()
export class ResourceAssignmentService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateResourceAssignmentDto) {
    // Validate Staff
    const staff = await this.prisma.resource.findUnique({
      where: { id: dto.staffId },
    });
    if (!staff || staff.type !== 'STAFF') {
      throw new NotFoundException('Invalid Staff ID');
    }

    // Validate Asset
    const asset = await this.prisma.resource.findUnique({
      where: { id: dto.assetId },
    });
    if (!asset || asset.type !== 'ASSET') {
      throw new NotFoundException('Invalid Asset ID');
    }

    // Validate overlap (simple check)
    const existing = await this.prisma.resourceAssignment.findFirst({
      where: {
        staffId: dto.staffId,
        dayOfWeek: dto.dayOfWeek,
        OR: [
          {
            startTime: { lte: dto.startTime },
            endTime: { gt: dto.startTime },
          },
          {
            startTime: { lt: dto.endTime },
            endTime: { gte: dto.endTime },
          },
        ],
      },
    });

    if (existing) {
      throw new BadRequestException(
        'Time slot overlaps with existing assignment',
      );
    }

    return this.prisma.resourceAssignment.create({
      data: {
        staffId: dto.staffId,
        assetId: dto.assetId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
      },
    });
  }

  async findAll(staffId?: string, assetId?: string) {
    const where: any = {};
    if (staffId) where.staffId = staffId;
    if (assetId) where.assetId = assetId;

    return this.prisma.resourceAssignment.findMany({
      where,
      include: {
        staff: true,
        asset: true,
      },
      orderBy: { dayOfWeek: 'asc' },
    });
  }

  async remove(id: string) {
    const assignment = await this.prisma.resourceAssignment.findUnique({
      where: { id },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    return this.prisma.resourceAssignment.delete({
      where: { id },
    });
  }
}
