import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { Injectable } from '@nestjs/common';
import { CODE_EXPIRY_MIN } from '../constants';

@Injectable()
export class AuthHelperService {
  constructor(private readonly jwtService: JwtService) {}

  async hashPassword(password: string): Promise<string> {
    return await bcrypt.hash(password, 10);
  }

  generateVerificationCode(length = 6): { code: string; expiry: Date } {
    const chars = '0123456789';
    let code = '';
    for (let i = 0; i < length; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const expiry = new Date(Date.now() + CODE_EXPIRY_MIN * 60 * 1000);
    return { code, expiry };
  }

  async validatePassword(password: string, hashed: string): Promise<boolean> {
    return await bcrypt.compare(password, hashed);
  }

  generateToken(user: { id: string; email: string; role: string }) {
    return this.jwtService.sign({
      id: user.id,
      email: user.email,
      role: user.role,
    });
  }

  verifyToken(token: string): any {
    return this.jwtService.verify(token);
  }
}
