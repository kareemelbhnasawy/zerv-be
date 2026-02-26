import {
  Controller,
  Get,
  Param,
} from '@nestjs/common';
import { ServiceService } from 'src/service/service.service';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Services')
@Controller('services')
export class UserServicesController {
  constructor(private readonly serviceService: ServiceService) {}

  @Get()
  findAll() {
    return this.serviceService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.serviceService.findOne(id);
  }

  @Get(':id/addons')
  listAddons(@Param('id') id: string) {
    return this.serviceService.listAddons(id);
  }
}
