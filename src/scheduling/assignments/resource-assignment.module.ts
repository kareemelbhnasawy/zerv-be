import { Module } from '@nestjs/common';
import { ResourceAssignmentService } from './resource-assignment.service';
import { ResourceAssignmentController } from './resource-assignment.controller';
import { PrismaModule } from 'src/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [ResourceAssignmentController],
  providers: [ResourceAssignmentService],
})
export class ResourceAssignmentModule {}
