import { NestFactory } from '@nestjs/core';
import { MailService } from './src/mail/mail.service';
import * as dotenv from 'dotenv';
import { AppModule } from './src/app.module';

dotenv.config();

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const mailService = app.get(MailService);

  // Expose the compile method for testing
  const html = (mailService as any).compileTemplate('otp', {
    name: 'Kareem',
    otp: '123456',
    expiresIn: '10:00 AM',
    CODE_EXPIRY_MIN: 10,
  });

  console.log('=== HTML OUTPUT START ===');
  console.log(html);
  console.log('=== HTML OUTPUT END ===');

  await app.close();
}

bootstrap().catch(console.error);
