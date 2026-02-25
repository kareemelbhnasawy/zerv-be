import {
  Body,
  Controller,
  Post,
  UseGuards,
  Request,
  Req,
  Get,
} from '@nestjs/common';
import { AdminService } from 'src/auth/admin/admin.service';
import { AuthHelperService } from 'src/auth/helper/helper.service';
import { CreateAdminDto } from 'src/dto/admin/create-admin.dto';
import { AuthGuard } from '@nestjs/passport';
import { ApiBody, ApiConsumes, ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';
import { VerifyAccountDto } from 'src/dto/user/verify-account.dto';
import { ForgetPassDto } from 'src/dto/user/forget-pass.dto';
import { ResetPassDto } from 'src/dto/user/reset-pass.dto';

@ApiTags('Admin - Auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private adminService: AdminService,
    private authHelper: AuthHelperService,
  ) {}

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Post('register')
  @Roles('ADMIN')
  async register(@Body() dto: CreateAdminDto, @Req() req) {
    return this.adminService.register(dto, req.user);
  }

  @Post('verify')
  async verifyAccount(@Body() dto: VerifyAccountDto) {
    const res = await this.adminService.verifyAccount(dto.email, dto.code);
    if (res?.verified) return { message: 'Account successfully verified' };
    return res;
  }

  @Post('resend-verification')
  async resendVerificationCode(@Body() dto: ForgetPassDto) {
    return this.adminService.resendVerificationCode(dto.email);
  }

  @Post('forget-password')
  async forgetPass(@Body() dto: ForgetPassDto) {
    return this.adminService.forgetPass(dto);
  }

  @Post('reset-password')
  async resetPass(@Body() dto: ResetPassDto) {
    return this.adminService.resetPass(dto);
  }

  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        email: { type: 'string', example: 'john@example.com' },
        password: { type: 'string', example: 'strongPass123' },
      },
    },
  })
  @UseGuards(AuthGuard('admin-local'))
  @Post('login')
  async login(@Request() req) {
    const payload = {
      id: req.user.id,
      email: req.user.email,
      role: 'ADMIN',
    };
    const user = await this.adminService.findById(req.user.id);
    return {
      user,
      access_token: this.authHelper.generateToken(payload),
    };
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('ADMIN')
  @Get('details')
  async details(@Request() req) {
    return this.adminService.findById(req.user.id);
  }
}
