import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BusinessService } from './business.service';
import { CreateBusinessDto } from 'src/dto/business/create-business';
import { GetBusinessQueryDto } from 'src/dto/business/get-business-query';

@ApiTags('Business')
@Controller('business')
export class BusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Post('register')
  async create(@Body() dto: CreateBusinessDto) {
    return this.businessService.createWithOwner(dto);
  }

  @Get()
  async getBusinesses(@Query() query: GetBusinessQueryDto) {
    return this.businessService.approvedBusiness(query);
  }

  @Get(':id')
  async getBusinessDetails(@Param('id') id: string) {
    return this.businessService.findOne(id);
  }
}
