import { Module } from '@nestjs/common';
import { UserAuthController } from './auth/user-auth.controller';
import { UserCategoriesController } from './categories/user-categories.controller';
import { UserServicesController } from './services/user-services.controller';
import { UserBookingsController } from './bookings/user-bookings.controller';
import { UserReviewsController } from './reviews/user-reviews.controller';
import { UserReviewsService } from './reviews/user-reviews.service';
import { UserService } from 'src/auth/user/user.service';
import { UserLocalStrategy } from 'src/auth/helper/local.strategy';
import { AuthHelperModule } from 'src/auth/helper/helper.module';
import { MailModule } from 'src/mail/mail.module';
import { MediaLibModule } from 'src/media-lib/media-lib.module';
import { CategoryService } from 'src/category/category.service';
import { ServiceService } from 'src/service/service.service';
import { BookingService } from 'src/booking/booking.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { OptionalJwtAuthGuard } from 'src/auth/helper/optional-jwt-auth.guard';
import { NotificationModule } from 'src/notification/notification.module';

@Module({
  imports: [AuthHelperModule, MailModule, MediaLibModule, NotificationModule],
  controllers: [
    UserAuthController,
    UserCategoriesController,
    UserServicesController,
    UserBookingsController,
    UserReviewsController,
  ],
  providers: [
    UserService,
    UserLocalStrategy,
    CategoryService,
    ServiceService,
    BookingService,
    OptionalJwtAuthGuard,
    UserReviewsService,
    PrismaService,
  ],
})
export class UserModule {}
