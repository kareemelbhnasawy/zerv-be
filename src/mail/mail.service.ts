import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SESClient, SendRawEmailCommand } from '@aws-sdk/client-ses';
import { CODE_EXPIRY_MIN } from 'src/auth/constants';
import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';

interface BookingEmailContext {
  bookingReference: string;
  businessName: string;
  branchName: string;
  branchAddress: string;
  serviceName: string;
  sessionName?: string | null;
  staffName?: string | null;
  roomName?: string | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  startTimeLabel: string;
  timezoneLabel: string;
  durationLabel: string;
  partySize: number;
  statusLabel: string;
  paymentStatusLabel: string;
  paymentMethodLabel: string;
  paymentReference?: string | null;
  notes?: string | null;
}

interface LogoAttachment {
  buffer: Buffer;
  mimeType: string;
  cid: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private sesClient: SESClient;
  private fromEmail?: string;
  private region?: string;
  private accessKeyId?: string;
  private secretAccessKey?: string;
  private logoAttachment: LogoAttachment | null | undefined;

  constructor() {
    this.region = process.env.AWS_REGION;
    this.accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    this.secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    this.fromEmail = process.env.AWS_SES_FROM_EMAIL;
    this.sesClient = new SESClient({
      region: this.region,
      credentials: {
        accessKeyId: this.accessKeyId as string,
        secretAccessKey: this.secretAccessKey as string,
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
      this.accessKeyId === 'replace-me' ||
      this.secretAccessKey === 'replace-me';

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
    const baseContext = this.getBaseTemplateContext();
    const templatePath = path.join(
      __dirname,
      'templates',
      `${templateName}.hbs`,
    );
    const templateSource = fs.readFileSync(templatePath, 'utf-8');
    const template = Handlebars.compile(templateSource);
    return template({ ...baseContext, ...context });
  }

  private getBaseTemplateContext() {
    const logo = this.getLogoAttachment();
    // If we have a local logo, use cid: reference for email embedding.
    // If MAIL_LOGO_URL is set, use the external URL directly.
    const externalUrl = (process.env.MAIL_LOGO_URL || '').trim();
    let logoSrc: Handlebars.SafeString | null = null;

    if (externalUrl) {
      logoSrc = new Handlebars.SafeString(externalUrl);
    } else if (logo) {
      logoSrc = new Handlebars.SafeString(`cid:${logo.cid}`);
    }

    return {
      brandName: 'Zerv',
      brandPrimary: '#0a2c24',
      brandAccent: '#16a085',
      logoSrc,
    };
  }

  /**
   * Load the logo image file once and cache it for CID attachment.
   * Works with all email clients (Gmail, Outlook, Apple Mail, etc.)
   */
  private getLogoAttachment(): LogoAttachment | null {
    if (this.logoAttachment !== undefined) {
      return this.logoAttachment;
    }

    // If an external URL is configured, we don't need a CID attachment
    if ((process.env.MAIL_LOGO_URL || '').trim()) {
      this.logoAttachment = null;
      return null;
    }

    // Look for email-optimized logo first, then fallback to full-res
    const possiblePaths = [
      path.join(process.cwd(), 'logo', 'email-logo.png'),
      path.join(process.cwd(), 'logo', 'Green_Icon.png'),
      path.join(__dirname, '..', '..', '..', 'logo', 'email-logo.png'),
      path.join(__dirname, '..', '..', '..', 'logo', 'Green_Icon.png'),
    ];

    for (const logoPath of possiblePaths) {
      if (!fs.existsSync(logoPath)) continue;

      try {
        const buffer = fs.readFileSync(logoPath);
        this.logoAttachment = {
          buffer,
          mimeType: 'image/png',
          cid: 'zerv-logo',
        };
        this.logger.log(
          `Loaded email logo from ${logoPath} (${buffer.length} bytes)`,
        );
        return this.logoAttachment;
      } catch (error: any) {
        this.logger.warn(
          `Failed to read email logo at ${logoPath}: ${error?.message || error}`,
        );
      }
    }

    this.logoAttachment = null;
    this.logger.warn(
      'No email logo found. Set MAIL_LOGO_URL or provide logo/email-logo.png.',
    );
    return null;
  }

  /**
   * Helper function to chunk base64 strings to 76 characters per line
   * This is required by the MIME specification (RFC 2045)
   */
  private chunkBase64String(str: string): string {
    const chunked = str.match(/.{1,76}/g);
    return chunked ? chunked.join('\r\n') : '';
  }

  /**
   * Build a raw MIME message with optional CID image attachment.
   * Uses multipart/related so the inline image renders in the HTML body.
   */
  private buildRawMimeMessage(
    to: string,
    subject: string,
    htmlBody: string,
  ): string {
    const boundary = `----=_Part_${Date.now()}_${Math.random().toString(36).substring(2)}`;
    const logo = this.getLogoAttachment();

    const headers = [
      `From: ${this.fromEmail}`,
      `To: ${to}`,
      `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,
      'MIME-Version: 1.0',
    ];

    if (!logo) {
      // No logo: simple HTML email
      headers.push('Content-Type: text/html; charset=UTF-8');
      headers.push('Content-Transfer-Encoding: 7bit');
      return headers.join('\r\n') + '\r\n\r\n' + htmlBody;
    }

    // With logo: multipart/related (HTML + inline image)
    headers.push(`Content-Type: multipart/related; boundary="${boundary}"`);

    // RFC 2045 requires base64 lines to be <= 76 characters
    const encodedLogo = this.chunkBase64String(logo.buffer.toString('base64'));

    const parts = [
      // HTML part
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: 7bit',
      '',
      htmlBody,
      // Image CID attachment
      `--${boundary}`,
      `Content-Type: ${logo.mimeType}; name="logo.png"`,
      'Content-Transfer-Encoding: base64',
      `Content-ID: <${logo.cid}>`,
      'Content-Disposition: inline; filename="logo.png"',
      '',
      encodedLogo,
      `--${boundary}--`,
    ];

    return headers.join('\r\n') + '\r\n\r\n' + parts.join('\r\n');
  }

  private async sendHtmlEmail(to: string, subject: string, htmlBody: string) {
    this.ensureConfigured();

    const rawMessage = this.buildRawMimeMessage(to, subject, htmlBody);

    const command = new SendRawEmailCommand({
      RawMessage: {
        Data: new TextEncoder().encode(rawMessage),
      },
    });

    try {
      await this.sesClient.send(command);
      this.logger.log(`Email sent successfully to ${to}`);
    } catch (error: any) {
      this.mapSesError(error);
    }
  }

  async sendWelcomeEmail(to: string, name: string) {
    const htmlBody = this.compileTemplate('welcome', { name });
    await this.sendHtmlEmail(to, 'Welcome to My App!', htmlBody);
  }

  async sendOtpEmail(
    to: string,
    context: { name: string; otp: string; expiresIn: string },
  ) {
    const htmlBody = this.compileTemplate('otp', {
      ...context,
      CODE_EXPIRY_MIN,
    });
    await this.sendHtmlEmail(to, 'Zerv OTP!', htmlBody);
  }

  async sendBookingConfirmationEmail(to: string, context: BookingEmailContext) {
    const htmlBody = this.compileTemplate(
      'booking-customer-confirmation',
      context,
    );
    await this.sendHtmlEmail(
      to,
      `${context.businessName} booking confirmed (${context.bookingReference})`,
      htmlBody,
    );
  }

  async sendBookingBusinessAlertEmail(
    to: string,
    context: BookingEmailContext,
  ) {
    const htmlBody = this.compileTemplate('booking-business-alert', context);
    await this.sendHtmlEmail(
      to,
      `New booking received (${context.bookingReference})`,
      htmlBody,
    );
  }
}
