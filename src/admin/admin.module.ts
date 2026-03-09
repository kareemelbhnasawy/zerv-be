import { Module } from '@nestjs/common';
import { AdminBusinessController } from './business/admin-business.controller';
import { AdminBranchesController } from './branches/admin-branches.controller';
import { AdminServicesController } from './services/admin-services.controller';
import { AdminStaffController } from './staff/admin-staff.controller';
import { AdminAssetsController } from './assets/admin-assets.controller';
import { AdminSchedulingController } from './scheduling/admin-scheduling.controller';
import { AdminBookingsController } from './bookings/admin-bookings.controller';
import { AdminAuthController } from './auth/admin-auth.controller';
import { AdminSettingsController } from './settings/admin-settings.controller';
import { BusinessSettingsController } from './settings/business-settings.controller';
import { AdminSessionsController } from './sessions/admin-sessions.controller';
import { AdminSettingsService } from './settings/admin-settings.service';
import { BusinessModule } from 'src/business/business.module';
import { AuthHelperModule } from 'src/auth/helper/helper.module';
import { AdminService } from 'src/auth/admin/admin.service';
import { AdminLocalStrategy } from 'src/auth/helper/local.strategy';
import { BranchService } from 'src/branch/branch.service';
import { ServiceService } from 'src/service/service.service';
import { StaffService } from 'src/staff/staff.service';
import { AssetService } from 'src/asset/asset.service';
import { SchedulingService } from 'src/scheduling/scheduling.service';
import { BookingService } from 'src/booking/booking.service';
import { SessionService } from 'src/session/session.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { MediaLibService } from 'src/media-lib/media-lib.service';
import { MailModule } from 'src/mail/mail.module';
import { MediaLibModule } from 'src/media-lib/media-lib.module';
import { AdminDashboardController } from './dashboard/admin-dashboard.controller';
import { AdminDashboardService } from './dashboard/admin-dashboard.service';
import { AdminOnboardingController } from './business/admin-onboarding.controller';
import { NotificationModule } from 'src/notification/notification.module';

@Module({
  imports: [
    BusinessModule,
    AuthHelperModule,
    MailModule,
    MediaLibModule,
    NotificationModule,
  ],
  controllers: [
    AdminBusinessController,
    AdminOnboardingController,
    AdminBranchesController,
    AdminServicesController,
    AdminStaffController,
    AdminAssetsController,
    AdminSchedulingController,
    AdminBookingsController,
    AdminAuthController,
    AdminSettingsController,
    BusinessSettingsController,
    AdminSessionsController,
    AdminDashboardController,
  ],
  providers: [
    AdminService,
    AdminLocalStrategy,
    BranchService,
    ServiceService,
    StaffService,
    AssetService,
    SchedulingService,
    BookingService,
    SessionService,
    AdminSettingsService,
    AdminDashboardService,
    PrismaService,
    MediaLibService,
  ],
})
export class AdminModule {}
