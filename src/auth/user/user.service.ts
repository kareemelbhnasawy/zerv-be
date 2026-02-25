import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuthHelperService } from '../helper/helper.service';
import { CreateUserDto } from 'src/dto/user/create-user.dto';
import { MailService } from 'src/mail/mail.service';
import { ForgetPassDto } from 'src/dto/user/forget-pass.dto';
import { ResetPassDto } from 'src/dto/user/reset-pass.dto';
import { UpdateUserDto } from 'src/dto/user/update-user.dto';
import { resetPassUserDto } from 'src/dto/user/reset-pass-user.dto';
import { MediaLibService } from 'src/media-lib/media-lib.service';

@Injectable()
export class UserService {
  constructor(
    private prisma: PrismaService,
    private helperAuth: AuthHelperService,
    private mailService: MailService,
    private mediaLib: MediaLibService,
  ) {}

  async validateCredentials(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });
    if (!user) return null;
    const isValid = await this.helperAuth.validatePassword(
      password,
      user.password,
    );
    return isValid ? user : null;
  }

  async register(dto: CreateUserDto) {
    const { code, expiry } = this.helperAuth.generateVerificationCode();
    const hashedPassword = await this.helperAuth.hashPassword(dto.password);
    await this.mailService.sendOtpEmail(dto.email, {
      name: `${dto.firstName} ${dto.lastName}`,
      otp: code,
      expiresIn: expiry.toLocaleTimeString('en-GB', {
        hour12: true,
        timeStyle: 'short',
      }),
    });
    return this.prisma.user.create({
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email,
        password: hashedPassword,
        verificationToken: code,
        verificationTokenExpiry: expiry,
      },
      select: { verificationToken: true },
    });
  }

  async forgetPass(dto: ForgetPassDto) {
    const { code, expiry } = this.helperAuth.generateVerificationCode();
    const user = await this.prisma.user.update({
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
      name: `${user.firstName} ${user.lastName}`,
      otp: code,
      expiresIn: expiry.toLocaleTimeString('en-GB', {
        hour12: true,
        timeStyle: 'short',
      }),
    });
    return { verificationToken: user.verificationToken };
  }

  async resetPass(dto: ResetPassDto) {
    const user = await this.prisma.user.findUnique({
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
    await this.prisma.user.update({
      where: { email: dto.email },
      data: {
        verificationToken: null,
        verificationTokenExpiry: null,
        password,
      },
    });
    return { message: 'Password successfully reset' };
  }

  async verifyAccount(email: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.verified) {
      throw new BadRequestException('Account already verified');
    }
    if (
      !user.verificationToken ||
      user.verificationToken !== code ||
      !user.verificationTokenExpiry ||
      user.verificationTokenExpiry < new Date()
    ) {
      throw new BadRequestException('Invalid or expired verification code');
    }

    return this.prisma.user.update({
      where: { email },
      data: {
        verified: true,
        verificationToken: null,
        verificationTokenExpiry: null,
      },
    });
  }

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        mobile: true,
        email: true,
        profilePhoto: true,
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    let profilePhotoUrl = await this.mediaLib.getAssetFile(user.profilePhoto);
    return { ...user, profilePhotoUrl };
  }

  async update(dto: UpdateUserDto, id: string) {
    const user = await this.prisma.user.update({
      where: { id },
      data: dto,
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async resetPassAuth(dto: resetPassUserDto, currentUser: any) {
    const password = await this.helperAuth.hashPassword(dto.password);
    await this.prisma.user.update({
      where: { id: currentUser.id },
      data: {
        password,
      },
    });
    return { message: 'Password successfully reset' };
  }
}
