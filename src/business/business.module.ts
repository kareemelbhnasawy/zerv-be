import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessController } from './business.controller';
import { BusinessService } from './business.service';
import { AuthHelperModule } from 'src/auth/helper/helper.module';
import { MediaLibService } from 'src/media-lib/media-lib.service';
import { MailService } from 'src/mail/mail.service';
import { StaffService } from 'src/staff/staff.service';

@Module({
  imports: [AuthHelperModule],
  controllers: [BusinessController],
  providers: [
    BusinessService,
    PrismaService,
    MediaLibService,
    MailService,
    StaffService,
  ],
  exports: [BusinessService],
})
export class BusinessModule {}
