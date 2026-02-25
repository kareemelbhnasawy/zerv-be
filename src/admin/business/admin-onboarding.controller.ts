import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from 'src/auth/helper/roles.decorator';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { BusinessService } from 'src/business/business.service';
import { CompleteOnboardingDto } from 'src/dto/onboarding/complete-onboarding.dto';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Onboarding')
@Controller('admin/onboarding')
export class AdminOnboardingController {
  constructor(private readonly businessService: BusinessService) {}

  @Post('complete')
  @ApiOperation({
    summary:
      'Complete admin onboarding wizard in one transaction (supports temp-id references)',
  })
  async completeOnboarding(
    @Body() dto: CompleteOnboardingDto,
    @Req() req,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.businessService.completeOnboarding(
      req.user,
      dto,
      idempotencyKey,
    );
  }
}
