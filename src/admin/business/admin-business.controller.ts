import {
  Body,
  Controller,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BusinessService } from 'src/business/business.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';
import { UpdateBusinessRequestDto } from 'src/dto/business/update-business.dto';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Business')
@Controller('admin/business')
export class AdminBusinessController {
  constructor(private readonly businessService: BusinessService) {}

  @Patch()
  async update(@Body() dto: UpdateBusinessRequestDto, @Req() req) {
    return this.businessService.update(req.user, dto);
  }
}
