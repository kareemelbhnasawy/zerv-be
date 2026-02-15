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
import { AssetService } from 'src/asset/asset.service';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateAssetDto } from 'src/dto/asset/create-asset.dto';
import { UpdateAssetDto } from 'src/dto/asset/update-asset.dto';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Assets')
@Controller('admin/assets')
export class AdminAssetsController {
  constructor(private readonly assetService: AssetService) {}

  @Post()
  create(@Body() dto: CreateAssetDto, @Req() req) {
    return this.assetService.create(dto, req.user);
  }

  @Get()
  findAll(@Req() req) {
    return this.assetService.findAll(req.user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req) {
    return this.assetService.findOne(id, req.user);
  }

  @Patch()
  update(@Body() dto: UpdateAssetDto, @Req() req) {
    return this.assetService.update(dto, req.user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req) {
    return this.assetService.remove(id, req.user);
  }
}
