import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  Patch,
  Get,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { UserService } from 'src/auth/user/user.service';
import { CreateUserDto } from 'src/dto/user/create-user.dto';
import { AuthHelperService } from 'src/auth/helper/helper.service';
import { VerifyAccountDto } from 'src/dto/user/verify-account.dto';
import { ForgetPassDto } from 'src/dto/user/forget-pass.dto';
import { ResetPassDto } from 'src/dto/user/reset-pass.dto';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';
import { UpdateUserDto } from 'src/dto/user/update-user.dto';
import { resetPassUserDto } from 'src/dto/user/reset-pass-user.dto';

@ApiTags('Auth')
@Controller('auth')
export class UserAuthController {
  constructor(
    private userService: UserService,
    private authHelper: AuthHelperService,
  ) {}

  @Post('register')
  async register(@Body() dto: CreateUserDto) {
    return this.userService.register(dto);
  }

  @Post('verify')
  async verifyAccount(@Body() dto: VerifyAccountDto) {
    const res = await this.userService.verifyAccount(dto.email, dto.code);
    if (res?.verified) return { message: 'Account successfully verified' };
    return res;
  }

  @Post('forget-password')
  async forgetPass(@Body() dto: ForgetPassDto) {
    return this.userService.forgetPass(dto);
  }

  @Post('reset-password')
  async resetPass(@Body() dto: ResetPassDto) {
    return this.userService.resetPass(dto);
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
  @UseGuards(AuthGuard('user-local'))
  @Post('login')
  async login(@Request() req) {
    const payload = { id: req.user.id, email: req.user.email, role: 'USER' };
    const user = await this.userService.findById(req.user.id);
    return {
      user,
      access_token: this.authHelper.generateToken(payload),
    };
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Patch()
  async update(@Body() dto: UpdateUserDto, @Request() req) {
    return this.userService.update(dto, req.user.id);
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Patch('password')
  async resetPassAuth(@Body() dto: resetPassUserDto, @Request() req) {
    return this.userService.resetPassAuth(dto, req.user.id);
  }

  @ApiBearerAuth('jwt')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles('USER')
  @Get('details')
  async details(@Request() req) {
    return this.userService.findById(req.user.id);
  }
}