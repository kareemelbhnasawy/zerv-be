import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthHelperModule } from './auth/helper/helper.module';
import { BusinessModule } from './business/business.module';
import { MediaLibModule } from './media-lib/media-lib.module';
import { MailModule } from './mail/mail.module';
import { SuperadminModule } from './superadmin/superadmin.module';
import { AdminModule } from './admin/admin.module';
import { UserModule } from './user/user.module';
import { CommissionsModule } from './commissions/commissions.module';
import { AdminReviewsModule } from './admin/reviews/admin-reviews.module';
import { ResourceAssignmentModule } from './scheduling/assignments/resource-assignment.module';
import { NotificationModule } from './notification/notification.module';
import { WaitlistModule } from './waitlist/waitlist.module';

@Module({
  imports: [
    PrismaModule,
    AuthHelperModule,
    BusinessModule,
    MediaLibModule,
    MailModule,
    SuperadminModule,
    AdminModule,
    UserModule,
    CommissionsModule,
    AdminReviewsModule,
    ResourceAssignmentModule,
    NotificationModule,
    WaitlistModule,
  ],
})
export class AppModule {}
