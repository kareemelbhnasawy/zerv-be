import {
  Controller,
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
}
