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
import { BranchService } from 'src/branch/branch.service';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateBranchDto } from 'src/dto/branch/create-branch.dto';
import { UpdateBranchDto } from 'src/dto/branch/update-branch.dto';
import { UpdateBranchStatusDto } from 'src/dto/branch/update-branch-status.dto';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Branches')
@Controller('admin/branches')
export class AdminBranchesController {
  constructor(private readonly branchService: BranchService) {}

  @Post()
  create(@Body() dto: CreateBranchDto, @Req() req) {
    return this.branchService.create(dto, req.user);
  }

  @Get()
  findAll(@Req() req) {
    return this.branchService.findAll(req.user);
  }

  @Patch()
  update(@Body() dto: UpdateBranchDto, @Req() req) {
    return this.branchService.update(dto, req.user);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateBranchStatusDto,
    @Req() req,
  ) {
    return this.branchService.updateStatus(id, dto.isActive, req.user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req) {
    return this.branchService.remove(id, req.user);
  }
}
