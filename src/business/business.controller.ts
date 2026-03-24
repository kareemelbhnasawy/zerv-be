import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { BusinessService } from './business.service';
import { CreateBusinessDto } from 'src/dto/business/create-business';
import { GetBusinessQueryDto } from 'src/dto/business/get-business-query';
import { StaffService } from 'src/staff/staff.service';

@ApiTags('Business')
@Controller('business')
export class BusinessController {
  constructor(
    private readonly businessService: BusinessService,
    private readonly staffService: StaffService,
  ) {}

  @Post('register')
  async create(@Body() dto: CreateBusinessDto) {
    return this.businessService.createWithOwner(dto);
  }

  @Get()
  async getBusinesses(@Query() query: GetBusinessQueryDto) {
    return this.businessService.approvedBusiness(query);
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Get business details by public URL slug' })
  async getBusinessBySlug(@Param('slug') slug: string) {
    return this.businessService.findBySlug(slug);
  }

  @Get(':id/staff')
  @ApiOperation({
    summary: 'Get public staff list for a business',
    description:
      'Returns the public staff array for an approved business using the same shape as the admin staff list, scoped to the requested business.',
  })
  async getBusinessStaff(@Param('id') id: string) {
    return this.staffService.findPublicByBusinessId(id);
  }

  @Get(':id')
  async getBusinessDetails(@Param('id') id: string) {
    return this.businessService.findOne(id);
  }

  @Get(':id/booking-settings')
  @ApiOperation({
    summary: 'Get public booking settings for a business',
    description:
      'Returns settings relevant to the public booking page: guest checkout, required fields, payment methods, booking policies, scheduling info.',
  })
  async getBookingSettings(@Param('id') id: string) {
    return this.businessService.getPublicBookingSettings(id);
  }
}
