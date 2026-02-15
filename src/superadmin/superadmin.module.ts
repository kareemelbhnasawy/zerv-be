import { Module } from '@nestjs/common';
import { SuperadminBusinessController } from './business/superadmin-business.controller';
import { SuperadminCategoriesController } from './categories/superadmin-categories.controller';
import { SuperadminAuthController } from './auth/superadmin-auth.controller';
import { BusinessModule } from 'src/business/business.module';
import { CategoryModule } from 'src/category/category.module';
import { AuthHelperModule } from 'src/auth/helper/helper.module';
import { SuperAdminService } from 'src/auth/super-admin/super-admin.service';
import { SuperAdminLocalStrategy } from 'src/auth/helper/local.strategy';

@Module({
  imports: [BusinessModule, CategoryModule, AuthHelperModule],
  controllers: [
    SuperadminBusinessController,
    SuperadminCategoriesController,
    SuperadminAuthController,
  ],
  providers: [SuperAdminService, SuperAdminLocalStrategy],
})
export class SuperadminModule {}
