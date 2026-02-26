import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ServiceService } from 'src/service/service.service';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { CreateServiceDto } from 'src/dto/service/create-service.dto';
import { Roles } from 'src/auth/helper/roles.decorator';
import { UpdateServiceDto } from 'src/dto/service/update-service.dto';
import { CreateServiceAddonDto } from 'src/dto/service/create-service-addon.dto';
import { UpdateServiceAddonDto } from 'src/dto/service/update-service-addon.dto';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Services')
@Controller('admin/services')
export class AdminServicesController {
  constructor(private readonly serviceService: ServiceService) {}

  @Post()
  create(@Body() dto: CreateServiceDto, @Req() req) {
    return this.serviceService.create(dto, req.user);
  }

  @Patch()
  update(@Body() dto: UpdateServiceDto, @Req() req) {
    return this.serviceService.update(dto, req.user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req) {
    return this.serviceService.remove(id, req.user);
  }

  @Post(':serviceId/addons')
  createAddon(
    @Param('serviceId') serviceId: string,
    @Body() dto: CreateServiceAddonDto,
    @Req() req,
  ) {
    return this.serviceService.createAddon(serviceId, dto, req.user);
  }

  @Get(':serviceId/addons')
  listAddons(@Param('serviceId') serviceId: string) {
    return this.serviceService.listAddons(serviceId, { includeInactive: true });
  }

  @Patch('addons/:addonId')
  updateAddon(
    @Param('addonId') addonId: string,
    @Body() dto: UpdateServiceAddonDto,
    @Req() req,
  ) {
    return this.serviceService.updateAddon(addonId, dto, req.user);
  }

  @Delete('addons/:addonId')
  removeAddon(@Param('addonId') addonId: string, @Req() req) {
    return this.serviceService.removeAddon(addonId, req.user);
  }
}
