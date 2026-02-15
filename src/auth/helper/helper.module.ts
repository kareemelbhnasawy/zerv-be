import { Module } from '@nestjs/common';
import { AuthHelperService } from './helper.service';
import { JwtModule } from '@nestjs/jwt';
import { JwtStrategy } from './jwt.strategy';

@Module({
  providers: [AuthHelperService, JwtStrategy],
  exports: [AuthHelperService, JwtModule],
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: '1d' },
    }),
  ],
})
export class AuthHelperModule {}
