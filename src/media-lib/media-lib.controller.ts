import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MediaLibService } from './media-lib.service';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/auth/helper/roles.decorator';
import { CreateMediaAssetDto } from 'src/dto/media-lib/create-asset.dto';
import { UpdateMediaAssetDto } from 'src/dto/media-lib/update-asset.dto';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN', 'SUPER_ADMIN', 'USER')
@ApiTags('Media Library')
@Controller('media-lib')
export class MediaLibController {
  constructor(private readonly mediaLibService: MediaLibService) {}

  @Get()
  async findAll(@Req() req) {
    return this.mediaLibService.getMediaFiles(req.user);
  }

  @Post()
  async create(@Body() dto: CreateMediaAssetDto, @Req() req) {
    return this.mediaLibService.createAssetFile(dto, req.user);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateMediaAssetDto,
    @Req() req,
  ) {
    return this.mediaLibService.updateAssetFile(id, dto, req.user);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req) {
    return this.mediaLibService.deleteAssetFile(id, req.user);
  }
}
