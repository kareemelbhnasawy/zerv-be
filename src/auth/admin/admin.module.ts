import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AuthHelperModule } from '../helper/helper.module';
import { MailModule } from 'src/mail/mail.module';
import { MediaLibModule } from 'src/media-lib/media-lib.module';

@Module({
  providers: [AdminService],
  imports: [AuthHelperModule, MailModule, MediaLibModule],
  exports: [AdminService],
})
export class AdminAuthModule {}
