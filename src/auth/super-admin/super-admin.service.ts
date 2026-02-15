import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuthHelperService } from '../helper/helper.service';

@Injectable()
export class SuperAdminService {
  constructor(
    private prisma: PrismaService,
    private helperAuth: AuthHelperService,
  ) {}

  async validateCredentials(email: string, password: string) {
    const superAdmin = await this.prisma.superAdmin.findUnique({
      where: { email },
    });
    if (!superAdmin) return null;
    const isValid = await this.helperAuth.validatePassword(
      password,
      superAdmin.password,
    );
    return isValid ? superAdmin : null;
  }
}
