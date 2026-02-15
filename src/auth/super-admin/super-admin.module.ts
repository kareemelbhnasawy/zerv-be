import { Module } from '@nestjs/common';
import { SuperAdminService } from './super-admin.service';
import { AuthHelperModule } from '../helper/helper.module';

@Module({
  providers: [SuperAdminService],
  imports: [AuthHelperModule],
  exports: [SuperAdminService],
})
export class SuperAdminAuthModule {}
