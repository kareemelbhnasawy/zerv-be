import { Controller, Post, UseGuards, Request } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AuthHelperService } from 'src/auth/helper/helper.service';
import { LoginSuperAdminDto } from 'src/dto/super-admin/login-super-admin.dto';

@ApiTags('SuperAdmin - Auth')
@Controller('superadmin/auth')
export class SuperadminAuthController {
  constructor(private authHelper: AuthHelperService) {}

  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiBody({ type: LoginSuperAdminDto })
  @UseGuards(AuthGuard('super-admin-local'))
  @Post('login')
  async login(@Request() req) {
    const payload = {
      id: req.user.id,
      email: req.user.email,
      role: 'SUPER_ADMIN',
    };
    return {
      access_token: this.authHelper.generateToken(payload),
    };
  }
}
