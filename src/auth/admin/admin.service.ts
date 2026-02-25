import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateAdminDto } from 'src/dto/admin/create-admin.dto';
import { AuthHelperService } from '../helper/helper.service';
import { MailService } from 'src/mail/mail.service';
import { ForgetPassDto } from 'src/dto/user/forget-pass.dto';
import { ResetPassDto } from 'src/dto/user/reset-pass.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private helperAuth: AuthHelperService,
    private mailService: MailService,
    private mediaLib: MediaLibService,
  ) {}

  async validateCredentials(email: string, password: string) {
    const admin = await this.prisma.admin.findUnique({
      where: { email },
    });
    if (!admin) return null;
    const isValid = await this.helperAuth.validatePassword(
      password,
      admin.password,
    );
    return isValid ? admin : null;
  }

  async register(dto: CreateAdminDto, currentUser: any) {
    const currentAdmin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });
    if (!currentAdmin) {
      throw new NotFoundException('Current admin not found');
    }
    if (!currentAdmin.isOwner) {
      throw new BadRequestException(
        'Only business owners can register new admins',
      );
    }
    const hashedPassword = await this.helperAuth.hashPassword(dto.password);
    const { code, expiry } = this.helperAuth.generateVerificationCode();
    await this.mailService.sendOtpEmail(dto.email, {
      name: dto.name,
      otp: code,
      expiresIn: expiry.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
    return this.prisma.admin.create({
      data: {
        name: dto.name,
        email: dto.email,
        password: hashedPassword,
        businessId: currentAdmin.businessId,
        verificationToken: code,
        verificationTokenExpiry: expiry,
      },
    });
  }

  async verifyAccount(email: string, code: string) {
    const admin = await this.prisma.admin.findUnique({ where: { email } });
    if (!admin) {
      throw new NotFoundException('User not found');
    }
    if (admin.verified) {
      throw new BadRequestException('Account already verified');
    }
    if (
      !admin.verificationToken ||
      admin.verificationToken !== code ||
      !admin.verificationTokenExpiry ||
      admin.verificationTokenExpiry < new Date()
    ) {
      throw new BadRequestException('Invalid or expired verification code');
    }
    console.log(`Verifying account for ${email} with code ${code}`);
    return this.prisma.admin.update({
      where: { email },
      data: {
        verified: true,
        verificationToken: null,
        verificationTokenExpiry: null,
      },
    });
  }

  async resendVerificationCode(email: string) {
    const admin = await this.prisma.admin.findUnique({ where: { email } });
    if (!admin) {
      throw new NotFoundException('User not found');
    }
    if (admin.verified) {
      throw new BadRequestException('Account already verified');
    }
    const { code, expiry } = this.helperAuth.generateVerificationCode();
    await this.prisma.admin.update({
      where: { email },
      data: {
        verificationToken: code,
        verificationTokenExpiry: expiry,
      },
    });
    await this.mailService.sendOtpEmail(email, {
      name: admin.name,
      otp: code,
      expiresIn: expiry.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
    return { message: 'Verification code sent successfully' };
  }

  async forgetPass(dto: ForgetPassDto) {
    const { code, expiry } = this.helperAuth.generateVerificationCode();
    const user = await this.prisma.admin.update({
      where: { email: dto.email },
      data: {
        verificationToken: code,
        verificationTokenExpiry: expiry,
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    await this.mailService.sendOtpEmail(dto.email, {
      name: user.name,
      otp: code,
      expiresIn: expiry.toLocaleTimeString('en-GB', {
        hour12: true,
        timeStyle: 'short',
      }),
    });
    return { verificationToken: user.verificationToken };
  }

  async resetPass(dto: ResetPassDto) {
    const user = await this.prisma.admin.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (!user.verified) {
      throw new BadRequestException('Account not verified');
    }
    if (
      !user.verificationToken ||
      user.verificationToken !== dto.code ||
      !user.verificationTokenExpiry ||
      user.verificationTokenExpiry < new Date()
    ) {
      throw new BadRequestException('Invalid or expired verification code');
    }
    const password = await this.helperAuth.hashPassword(dto.password);
    await this.prisma.admin.update({
      where: { id: user.id },
      data: {
        verificationToken: null,
        verificationTokenExpiry: null,
        password,
      },
    });
    return { message: 'Password successfully reset' };
  }

  async findById(id: string) {
    const admin = await this.prisma.admin.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        isOwner: true,
        business: { include: { socialLinks: true } },
      },
    });
    if (!admin) {
      throw new NotFoundException('User not found');
    }
    const logoUrl = await this.mediaLib.getAssetFile(admin.business.logo);
    return { ...admin, business: { ...admin.business, logoUrl } };
  }
}
