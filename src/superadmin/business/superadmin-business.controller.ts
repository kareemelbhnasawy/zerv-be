import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BusinessService } from 'src/business/business.service';
import { ApprovalBusinessDto } from 'src/dto/business/approve-business';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('SUPER_ADMIN')
@ApiTags('SuperAdmin - Business')
@Controller('superadmin/business')
export class SuperadminBusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Post('approve')
  async approve(@Body() dto: ApprovalBusinessDto) {
    const res = await this.businessService.approveBusiness(dto);
    if (res.approved) return { message: 'Business successfully approved' };
    return res;
  }

  @Post('approve-request')
  async approveRequest(@Body() dto: ApprovalBusinessDto) {
    const res = await this.businessService.approveBusinessRequest(dto);
    if (res.approved) return { message: 'Business successfully approved' };
    return res;
  }

  @Post('reject')
  async reject(@Body() dto: ApprovalBusinessDto) {
    const res = await this.businessService.deleteBusiness(dto);
    if (res.id)
      return { message: 'Business successfully rejected and deleted' };
    return res;
  }

  @Post('reject-request')
  async rejectRequest(@Body() dto: ApprovalBusinessDto) {
    const res = await this.businessService.deleteBusinessRequest(dto);
    if (res.id)
      return { message: 'Business successfully rejected and deleted' };
    return res;
  }

  @Get('pending')
  async getPendingBusinesses() {
    return this.businessService.pendingBusiness();
  }

  @Get('pending-requests')
  async getPendingBusinessesRequest() {
    return this.businessService.pendingBusinessRequests();
  }
}
