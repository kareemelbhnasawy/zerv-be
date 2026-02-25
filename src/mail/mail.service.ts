import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { CODE_EXPIRY_MIN } from 'src/auth/constants';
import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private sesClient: SESClient;
  private fromEmail?: string;
  private region?: string;
  private accessKeyId?: string;
  private secretAccessKey?: string;

  constructor() {
    this.region = process.env.AWS_REGION;
    this.accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    this.secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    this.fromEmail = process.env.AWS_SES_FROM_EMAIL;
    this.sesClient = new SESClient({
      region: this.region,
      credentials: {
        accessKeyId: this.accessKeyId,
        secretAccessKey: this.secretAccessKey,
      },
    });
  }

  private ensureConfigured() {
    const missing: string[] = [];
    if (!this.region) missing.push('AWS_REGION');
    if (!this.accessKeyId) missing.push('AWS_ACCESS_KEY_ID');
    if (!this.secretAccessKey) missing.push('AWS_SECRET_ACCESS_KEY');
    if (!this.fromEmail) missing.push('AWS_SES_FROM_EMAIL');

    const placeholderCreds =
      this.accessKeyId === 'replace-me' || this.secretAccessKey === 'replace-me';

    if (missing.length > 0 || placeholderCreds) {
      throw new ServiceUnavailableException(
        'Email service is not configured. Set valid AWS SES environment variables.',
      );
    }
  }

  private mapSesError(error: any): never {
    const message = String(error?.message || '');
    const code = String(error?.name || error?.Code || '');
    this.logger.error(`SES send failed (${code}): ${message}`);

    if (code === 'InvalidClientTokenId' || code === 'SignatureDoesNotMatch') {
      throw new ServiceUnavailableException(
        'Email service credentials are invalid. Please check AWS SES credentials.',
      );
    }

    if (
      code === 'MessageRejected' ||
      message.includes('Email address is not verified')
    ) {
      throw new ServiceUnavailableException(
        'Email delivery rejected by SES. In sandbox mode, verify sender and recipient emails first.',
      );
    }

    throw new ServiceUnavailableException(
      'Email service is temporarily unavailable. Please try again later.',
    );
  }

  private compileTemplate(templateName: string, context: any): string {
    const templatePath = path.join(
      __dirname,
      'templates',
      `${templateName}.hbs`,
    );
    const templateSource = fs.readFileSync(templatePath, 'utf-8');
    const template = Handlebars.compile(templateSource);
    return template(context);
  }

  async sendWelcomeEmail(to: string, name: string) {
    this.ensureConfigured();
    const htmlBody = this.compileTemplate('welcome', { name });

    const command = new SendEmailCommand({
      Source: this.fromEmail,
      Destination: {
        ToAddresses: [to],
      },
      Message: {
        Subject: {
          Data: 'Welcome to My App!',
          Charset: 'UTF-8',
        },
        Body: {
          Html: {
            Data: htmlBody,
            Charset: 'UTF-8',
          },
        },
      },
    });

    try {
      await this.sesClient.send(command);
    } catch (error: any) {
      this.mapSesError(error);
    }
  }

  async sendOtpEmail(
    to: string,
    context: { name: string; otp: string; expiresIn: string },
  ) {
    this.ensureConfigured();
    const htmlBody = this.compileTemplate('otp', {
      ...context,
      CODE_EXPIRY_MIN,
    });

    const command = new SendEmailCommand({
      Source: this.fromEmail,
      Destination: {
        ToAddresses: [to],
      },
      Message: {
        Subject: {
          Data: 'Zerv OTP!',
          Charset: 'UTF-8',
        },
        Body: {
          Html: {
            Data: htmlBody,
            Charset: 'UTF-8',
          },
        },
      },
    });

    try {
      await this.sesClient.send(command);
    } catch (error: any) {
      this.mapSesError(error);
    }
  }
}
