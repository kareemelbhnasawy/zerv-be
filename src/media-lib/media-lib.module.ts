import { Module } from '@nestjs/common';
import { MediaLibService } from './media-lib.service';
import { MediaLibController } from './media-lib.controller';
import { PrismaService } from 'src/prisma/prisma.service';

@Module({
  providers: [MediaLibService, PrismaService],
  controllers: [MediaLibController],
  exports: [MediaLibService],
})
export class MediaLibModule {}
