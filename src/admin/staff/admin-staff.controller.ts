import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { StaffService } from 'src/staff/staff.service';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateStaffDto } from 'src/dto/staff/create-staff.dto';
import { UpdateStaffDto } from 'src/dto/staff/update-staff.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Staff')
@Controller('admin/staff')
export class AdminStaffController {
  constructor(private readonly staffService: StaffService) {}

  @Post()
  create(@Body() dto: CreateStaffDto, @Req() req) {
    return this.staffService.create(dto, req.user);
  }

  @Get()
  findAll(@Req() req) {
    return this.staffService.findAll(req.user);
  }

  @Patch()
  update(@Body() dto: UpdateStaffDto, @Req() req) {
    return this.staffService.update(dto, req.user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req) {
    return this.staffService.remove(id, req.user);
  }
}
