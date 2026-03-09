import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { MediaLibService } from './media-lib.service';

@ApiTags('Media Library')
@Controller('media-lib')
export class MediaLibPublicController {
  constructor(private readonly mediaLibService: MediaLibService) {}

  @Get('public/:id')
  async getPublicSystemAsset(@Param('id') id: string, @Res() res: Response) {
    const file = await this.mediaLibService.getSystemAssetPublicFile(id);
    if (!file) {
      throw new NotFoundException('Asset not found');
    }

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(file.buffer);
  }
}
