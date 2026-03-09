import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { App, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

interface PushTokenRecord {
  id: string;
  token: string;
}

interface PushMessagePayload {
  title: string;
  body: string;
  data?: Record<string, string>;
}

@Injectable()
export class PushNotificationService {
  private readonly logger = new Logger(PushNotificationService.name);
  private readonly enabled: boolean;
  private readonly app: App | null;

  constructor(private readonly prisma: PrismaService) {
    const pushEnabledRaw = (process.env.PUSH_NOTIFICATIONS_ENABLED || '').trim();
    const explicitlyDisabled = pushEnabledRaw.toLowerCase() === 'false';

    if (explicitlyDisabled) {
      this.enabled = false;
      this.app = null;
      this.logger.log('Push notifications are disabled via PUSH_NOTIFICATIONS_ENABLED=false');
      return;
    }

    const credentialsRaw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
    if (!credentialsRaw) {
      this.enabled = false;
      this.app = null;
      this.logger.warn('Push notifications are disabled: FIREBASE_SERVICE_ACCOUNT_JSON is missing');
      return;
    }

    try {
      const parsed = JSON.parse(credentialsRaw);
      if (typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }

      const appName = 'bookly-fcm';
      const existing = getApps().find((item) => item.name === appName);
      this.app = existing || initializeApp({ credential: cert(parsed) }, appName);
      this.enabled = true;
    } catch (error: any) {
      this.enabled = false;
      this.app = null;
      this.logger.error(
        `Push notifications disabled due to invalid firebase credentials: ${error?.message || error}`,
      );
    }
  }

  private isInvalidTokenError(code: string | undefined) {
    if (!code) return false;
    return (
      code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token' ||
      code === 'messaging/invalid-argument'
    );
  }

  private chunk<T>(items: T[], size: number): T[][] {
    const result: T[][] = [];
    for (let i = 0; i < items.length; i += size) {
      result.push(items.slice(i, i + size));
    }
    return result;
  }

  async sendToPushTokens(
    tokens: PushTokenRecord[],
    payload: PushMessagePayload,
    context?: { bookingId?: string; recipientType?: 'customer' | 'business' },
  ) {
    if (!this.enabled || !this.app) {
      return { sent: 0, failed: 0, invalidated: 0, skipped: tokens.length };
    }

    const uniqueTokens = new Map<string, PushTokenRecord>();
    for (const item of tokens) {
      if (!item?.token) continue;
      uniqueTokens.set(item.token, item);
    }

    const tokenRecords = Array.from(uniqueTokens.values());
    if (tokenRecords.length === 0) {
      return { sent: 0, failed: 0, invalidated: 0, skipped: 0 };
    }

    const messaging = getMessaging(this.app);
    const chunks = this.chunk(tokenRecords, 500);

    let sent = 0;
    let failed = 0;
    const invalidTokenIds = new Set<string>();

    for (const chunk of chunks) {
      try {
        const response = await messaging.sendEachForMulticast({
          tokens: chunk.map((record) => record.token),
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: payload.data,
        });

        sent += response.successCount;
        failed += response.failureCount;

        const updates: Promise<any>[] = [];
        response.responses.forEach((item, idx) => {
          const tokenRecord = chunk[idx];
          if (!tokenRecord) return;

          if (item.success) {
            updates.push(
              this.prisma.pushToken.update({
                where: { id: tokenRecord.id },
                data: {
                  lastSentAt: new Date(),
                  failureCount: 0,
                },
              }),
            );
            return;
          }

          const code = item.error?.code;
          const invalidate = this.isInvalidTokenError(code);
          if (invalidate) {
            invalidTokenIds.add(tokenRecord.id);
          }

          updates.push(
            this.prisma.pushToken.update({
              where: { id: tokenRecord.id },
              data: {
                failureCount: { increment: 1 },
                ...(invalidate
                  ? {
                      isActive: false,
                      invalidatedAt: new Date(),
                    }
                  : {}),
              },
            }),
          );
        });

        await Promise.allSettled(updates);
      } catch (error: any) {
        failed += chunk.length;
        this.logger.warn(
          JSON.stringify({
            event: 'push_send_chunk_failed',
            bookingId: context?.bookingId,
            recipientType: context?.recipientType,
            reason: error?.message || String(error),
            count: chunk.length,
          }),
        );
      }
    }

    return {
      sent,
      failed,
      invalidated: invalidTokenIds.size,
      skipped: 0,
    };
  }
}
