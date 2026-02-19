import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { SuperAdminService } from '../super-admin/super-admin.service';
import { AdminService } from '../admin/admin.service';
import { UserService } from '../user/user.service';

@Injectable()
export class SuperAdminLocalStrategy extends PassportStrategy(
  Strategy,
  'super-admin-local',
) {
  constructor(private superAdminService: SuperAdminService) {
    super({ usernameField: 'email' });
  }

  async validate(email: string, password: string) {
    const user = await this.superAdminService.validateCredentials(
      email,
      password,
    );
    if (!user) throw new UnauthorizedException('Invalid email or password');
    return user;
  }
}

@Injectable()
export class AdminLocalStrategy extends PassportStrategy(
  Strategy,
  'admin-local',
) {
  constructor(private adminService: AdminService) {
    super({ usernameField: 'email' });
  }

  async validate(email: string, password: string) {
    const user = await this.adminService.validateCredentials(email, password);
    if (!user) throw new UnauthorizedException('Invalid email or password');
    console.log(
      `AdminLocalStrategy: User ${email} verified status: ${user.verified}`,
    );
    if (!user.verified) throw new UnauthorizedException('Unverified account');
    return user;
  }
}

@Injectable()
export class UserLocalStrategy extends PassportStrategy(
  Strategy,
  'user-local',
) {
  constructor(private userService: UserService) {
    super({ usernameField: 'email' });
  }

  async validate(email: string, password: string) {
    const user = await this.userService.validateCredentials(email, password);
    if (!user) throw new UnauthorizedException('Invalid email or password');
    if (!user.verified) throw new UnauthorizedException('Unverified account');
    return user;
  }
}
