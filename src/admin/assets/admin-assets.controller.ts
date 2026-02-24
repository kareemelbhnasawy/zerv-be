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
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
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
  @ApiOperation({ summary: 'Create a new asset' })
  create(@Body() dto: CreateAssetDto, @Req() req) {
    return this.assetService.create(dto, req.user);
  }

  @Get()
  @ApiOperation({ summary: 'Get all assets' })
  findAll(@Req() req) {
    return this.assetService.findAll(req.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get asset by ID' })
  findOne(@Param('id') id: string, @Req() req) {
    return this.assetService.findOne(id, req.user);
  }

  @Patch()
  @ApiOperation({
    summary: 'Update an asset',
    description:
      'Update asset details including booking mode. When changing booking mode (STATIC/DYNAMIC), ' +
      'the change will take effect after the last existing booking if there are any. ' +
      'To cancel a pending booking mode transition, send pendingBookingMode: null.',
  })
  update(@Body() dto: UpdateAssetDto, @Req() req) {
    // Check raw body for explicit pendingBookingMode: null (ValidationPipe strips null values)
    const cancelPendingTransition =
      req.body &&
      'pendingBookingMode' in req.body &&
      req.body.pendingBookingMode === null;
    return this.assetService.update(dto, req.user, { cancelPendingTransition });
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an asset' })
  remove(@Param('id') id: string, @Req() req) {
    return this.assetService.remove(id, req.user);
  }

  @Get(':id/booking-mode-status')
  @ApiOperation({
    summary: 'Get asset booking mode status',
    description:
      'Returns current booking mode, pending mode change, and info about existing bookings that may block immediate mode change.',
  })
  getBookingModeStatus(@Param('id') id: string, @Req() req) {
    return this.assetService.getBookingModeStatus(id, req.user);
  }

  @Delete(':id/booking-mode-transition')
  @ApiOperation({
    summary: 'Cancel pending booking mode transition',
    description: 'Cancel a scheduled booking mode change that has not yet taken effect.',
  })
  cancelBookingModeTransition(@Param('id') id: string, @Req() req) {
    return this.assetService.cancelBookingModeTransition(id, req.user);
  }
}
