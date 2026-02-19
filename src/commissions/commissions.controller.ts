import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { CommissionsService } from './commissions.service';
import { CreateCommissionDto } from './dto/create-commission.dto';
import {
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiTags('Admin - Commissions')
@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@Controller('admin/commissions')
export class CommissionsController {
  constructor(private readonly commissionsService: CommissionsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new commission rule' })
  create(@Body() createCommissionDto: CreateCommissionDto) {
    return this.commissionsService.create(createCommissionDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all commission rules' })
  @ApiQuery({ name: 'staffId', required: false })
  findAll(@Query('staffId') staffId?: string) {
    return this.commissionsService.findAll(staffId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a commission rule' })
  update(@Param('id') id: string, @Body() dto: CreateCommissionDto) {
    return this.commissionsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a commission rule' })
  remove(@Param('id') id: string) {
    return this.commissionsService.remove(id);
  }
}
