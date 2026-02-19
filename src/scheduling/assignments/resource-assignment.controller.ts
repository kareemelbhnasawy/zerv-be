import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ResourceAssignmentService } from './resource-assignment.service';
import { CreateResourceAssignmentDto } from './dto/create-assignment.dto';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiTags('Admin - Resource Assignments')
@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@Controller('admin/scheduling/assignments')
export class ResourceAssignmentController {
  constructor(private readonly assignmentService: ResourceAssignmentService) {}

  @Post()
  @ApiOperation({ summary: 'Assign a staff member to an asset/room' })
  create(@Body() dto: CreateResourceAssignmentDto) {
    return this.assignmentService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get assignments' })
  @ApiQuery({ name: 'staffId', required: false })
  @ApiQuery({ name: 'assetId', required: false })
  findAll(
    @Query('staffId') staffId?: string,
    @Query('assetId') assetId?: string,
  ) {
    return this.assignmentService.findAll(staffId, assetId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an assignment' })
  remove(@Param('id') id: string) {
    return this.assignmentService.remove(id);
  }
}
