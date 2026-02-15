import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { AuthHelperModule } from '../helper/helper.module';
import { MailModule } from 'src/mail/mail.module';
import { MediaLibModule } from 'src/media-lib/media-lib.module';

@Module({
  providers: [UserService],
  imports: [AuthHelperModule, MailModule, MediaLibModule],
  exports: [UserService],
})
export class UserAuthModule {}
