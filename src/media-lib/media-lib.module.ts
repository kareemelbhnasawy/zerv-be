import { Module } from '@nestjs/common';
import { MediaLibService } from './media-lib.service';
import { MediaLibController } from './media-lib.controller';
import { PrismaService } from 'src/prisma/prisma.service';
import { MediaLibPublicController } from './media-lib-public.controller';

@Module({
  providers: [MediaLibService, PrismaService],
  controllers: [MediaLibController, MediaLibPublicController],
  exports: [MediaLibService],
})
export class MediaLibModule {}
