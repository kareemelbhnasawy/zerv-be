import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingStatus, PaymentStatus } from '@prisma/client';
import { CreateBookingDto } from 'src/dto/booking/create-booking.dto';
import { CreateGuestBookingDto } from 'src/dto/booking/create-guest-booking.dto';
import { CreateAdminBookingDto } from 'src/dto/booking/create-admin-booking.dto';
import { RescheduleBookingDto } from 'src/dto/booking/reschedule-booking.dto';
import { GetAvailabilityDto } from 'src/dto/booking/get-availability.dto';
import { UpdateBookingDto } from 'src/dto/booking/update-booking.dto';
import { MailService } from 'src/mail/mail.service';
import { NotificationService } from 'src/notification/notification.service';
import { PushNotificationService } from 'src/notification/push-notification.service';

export interface TimeSlot {
  startTime: string;
  endTime: string;
  resourceId?: string;
  resourceName?: string;
  resourceType?: string;
  // STATIC mode session info
  sessionId?: string;
  sessionName?: string;
  maxParticipants?: number;
  currentParticipants?: number;
  availableSpots?: number;
  price?: number;
}

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);

  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
    private notificationService: NotificationService,
    private pushNotificationService: PushNotificationService,
  ) {}

  /**
   * Fetch business settings for a given branch.
   * Returns the settings JSON fields or sensible defaults.
   */
  private async getBusinessSettings(branchId: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { businessId: true },
    });
    if (!branch) return null;

    const settings = await this.prisma.businessSettings.findUnique({
      where: { businessId: branch.businessId },
    });

    return {
      bookingPolicies: (settings?.bookingPolicies as any) || {},
      schedulingSettings: (settings?.schedulingSettings as any) || {},
      customerSettings: (settings?.customerSettings as any) || {},
      paymentSettings: (settings?.paymentSettings as any) || {},
      notificationSettings: (settings?.notificationSettings as any) || {},
      calendarSettings: (settings?.calendarSettings as any) || {},
    };
  }

  /**
   * Validate booking time against business policies (lead time, max advance booking).
   */
  private validateBookingTimePolicy(startDateTime: Date, bookingPolicies: any) {
    const now = new Date();

    // Minimum booking lead time (hours)
    const leadTimeHours = bookingPolicies.bookingLeadTime;
    if (leadTimeHours !== undefined && leadTimeHours > 0) {
      const minBookingTime = new Date(
        now.getTime() + leadTimeHours * 60 * 60 * 1000,
      );
      if (startDateTime < minBookingTime) {
        throw new BadRequestException(
          `Bookings must be made at least ${leadTimeHours} hour(s) in advance`,
        );
      }
    }

    // Maximum advance booking (days)
    const maxAdvanceDays = bookingPolicies.maxAdvanceBooking;
    if (maxAdvanceDays !== undefined && maxAdvanceDays > 0) {
      const maxBookingDate = new Date(
        now.getTime() + maxAdvanceDays * 24 * 60 * 60 * 1000,
      );
      if (startDateTime > maxBookingDate) {
        throw new BadRequestException(
          `Bookings cannot be made more than ${maxAdvanceDays} day(s) in advance`,
        );
      }
    }
  }

  /**
   * Determine initial booking status based on auto-confirmation setting.
   */
  private getInitialBookingStatus(bookingPolicies: any): string {
    if (bookingPolicies.autoConfirmation === true) {
      return 'CONFIRMED';
    }
    return 'PENDING';
  }

  /**
   * Get the effective booking mode for a resource at a specific date.
   * Considers pending transitions - if booking date is on or after
   * the transition effective date, returns the pending mode.
   */
  private getEffectiveBookingModeAtDate(
    resource: any,
    bookingDate: Date,
  ): string {
    const currentMode = resource.bookingMode;
    const pendingMode = resource.pendingBookingMode;
    const effectiveDate = resource.bookingModeEffectiveDate;

    // If there's a pending transition and the booking date is on or after the effective date
    if (pendingMode && effectiveDate && bookingDate >= new Date(effectiveDate)) {
      return pendingMode;
    }

    return currentMode;
  }

  private getEffectiveSessionCapacity(
    baseCapacity: number,
    schedulingSettings: any,
  ): number {
    const allowOverbooking = schedulingSettings?.allowOverbooking === true;
    if (!allowOverbooking) {
      return baseCapacity;
    }

    const overbookingType =
      String(schedulingSettings?.overbookingType || 'percentage').toLowerCase() ===
      'fixed'
        ? 'fixed'
        : 'percentage';

    if (overbookingType === 'fixed') {
      const fixedCount = Math.max(
        0,
        Math.floor(Number(schedulingSettings?.overbookingFixedCount) || 0),
      );
      return baseCapacity + fixedCount;
    }

    const overbookingPercentage = Math.max(
      0,
      Number(schedulingSettings?.overbookingPercentage) || 0,
    );
    return Math.ceil(baseCapacity * (1 + overbookingPercentage / 100));
  }

  private normalizeSelectionValue(value?: string | null): string | null {
    if (value === undefined || value === null) {
      return null;
    }

    const normalized = String(value).trim();
    if (!normalized) {
      return null;
    }

    const lower = normalized.toLowerCase();
    if (
      [
        'no-preference',
        'no preference',
        'no_preference',
        'no-preference-room',
        'no preference room',
        'no_preference_room',
        'auto',
        'automatic',
        'null',
      ].includes(lower)
    ) {
      return null;
    }

    return normalized;
  }

  private extractAssignmentPreference(input: any) {
    const staffId = this.normalizeSelectionValue(
      input?.staffId ?? input?.resourceId ?? null,
    );
    const roomId = this.normalizeSelectionValue(
      input?.roomId ?? input?.assetId ?? null,
    );

    return { staffId, roomId };
  }

  private normalizeAddonSelections(rawAddons?: Array<{ addonId: string; quantity?: number }>) {
    if (!Array.isArray(rawAddons)) {
      return [];
    }

    const entries = rawAddons
      .filter((item) => item && typeof item.addonId === 'string')
      .map((item) => ({
        addonId: item.addonId.trim(),
        quantity:
          item.quantity === undefined || item.quantity === null
            ? 1
            : Math.floor(Number(item.quantity)),
      }))
      .filter((item) => item.addonId.length > 0);

    for (const item of entries) {
      if (!Number.isFinite(item.quantity) || item.quantity < 1) {
        throw new BadRequestException('Addon quantity must be a positive integer');
      }
    }

    const deduped = new Map<string, number>();
    for (const item of entries) {
      deduped.set(item.addonId, (deduped.get(item.addonId) || 0) + item.quantity);
    }

    return Array.from(deduped.entries()).map(([addonId, quantity]) => ({
      addonId,
      quantity,
    }));
  }

  private async applyBookingAddons(
    bookingId: string,
    serviceId: string,
    rawAddons?: Array<{ addonId: string; quantity?: number }>,
  ) {
    const selections = this.normalizeAddonSelections(rawAddons);
    if (selections.length === 0) {
      return;
    }

    const addonIds = selections.map((item) => item.addonId);
    const available = await this.prisma.serviceAddon.findMany({
      where: {
        id: { in: addonIds },
        serviceId,
        isActive: true,
      },
      select: {
        id: true,
        price: true,
      },
    });

    if (available.length !== addonIds.length) {
      throw new BadRequestException(
        'One or more selected addons are invalid for the selected service',
      );
    }

    const addonPriceMap = new Map(available.map((item) => [item.id, item.price]));
    await this.prisma.bookingAddon.createMany({
      data: selections.map((item) => {
        const unitPrice = addonPriceMap.get(item.addonId) || 0;
        return {
          bookingId,
          addonId: item.addonId,
          quantity: item.quantity,
          unitPrice,
          totalPrice: unitPrice * item.quantity,
        };
      }),
    });
  }

  private normalizeBookingStatusInput(
    value?: string | null,
  ): BookingStatus | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }

    const normalized = String(value).trim();
    if (!normalized) {
      return undefined;
    }

    const upper = normalized.toUpperCase().replace(/[\s-]+/g, '_');
    const map: Record<string, BookingStatus> = {
      PENDING: BookingStatus.PENDING,
      CONFIRMED: BookingStatus.CONFIRMED,
      ATTENDED: BookingStatus.ATTENDED,
      CANCELLED: BookingStatus.CANCELLED,
      NO_SHOW: BookingStatus.NO_SHOW,
      COMPLETED: BookingStatus.COMPLETED,
      NEED_CONFIRM: BookingStatus.NEEDS_CONFIRMATION,
      NEED_CONFIRMATION: BookingStatus.NEEDS_CONFIRMATION,
      NEEDS_CONFIRM: BookingStatus.NEEDS_CONFIRMATION,
      NEEDS_CONFIRMATION: BookingStatus.NEEDS_CONFIRMATION,
    };

    const resolved = map[upper];
    if (!resolved) {
      throw new BadRequestException(
        'Invalid booking status. Supported values: confirmed, pending, attended, cancelled, need_confirm, no_show',
      );
    }

    return resolved;
  }

  private normalizePaymentStatusInput(
    value?: string | null,
  ): PaymentStatus | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }

    const normalized = String(value).trim();
    if (!normalized) {
      return undefined;
    }

    const upper = normalized.toUpperCase().replace(/[\s-]+/g, '_');
    const map: Record<string, PaymentStatus> = {
      PAID: PaymentStatus.PAID,
      UNPAID: PaymentStatus.UNPAID,
      REFUNDED: PaymentStatus.REFUNDED,
      PARTIALLY_PAID: PaymentStatus.PARTIALLY_PAID,
      NEED_CONFIRM: PaymentStatus.UNPAID,
      NEED_CONFIRMATION: PaymentStatus.UNPAID,
      NEEDS_CONFIRM: PaymentStatus.UNPAID,
      NEEDS_CONFIRMATION: PaymentStatus.UNPAID,
    };

    const resolved = map[upper];
    if (!resolved) {
      throw new BadRequestException(
        'Invalid payment status. Supported values: paid, unpaid, need_confirm',
      );
    }

    return resolved;
  }

  private normalizePaymentMethodInput(value?: string | null): string | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }

    const normalized = String(value).trim();
    if (!normalized) {
      return undefined;
    }

    const lower = normalized.toLowerCase().replace(/[\s-]+/g, '_');

    if (['bank_transfer', 'transfer', 'bank'].includes(lower)) {
      return 'bank_transfer';
    }
    if (['cash_on_arrival', 'cash'].includes(lower)) {
      return 'cash_on_arrival';
    }
    if (['card_on_arrival', 'card'].includes(lower)) {
      return 'card_on_arrival';
    }
    if (['online_payment', 'online', 'payment_gateway'].includes(lower)) {
      return 'online_payment';
    }
    if (['instapay', 'insta_pay'].includes(lower)) {
      return 'instapay';
    }

    return lower;
  }

  private inferStatusFromPayment(
    paymentMethod?: string,
    paymentStatus?: PaymentStatus,
  ): BookingStatus | undefined {
    if (!paymentStatus) {
      return undefined;
    }

    const method = this.normalizePaymentMethodInput(paymentMethod || '');
    if (paymentStatus === PaymentStatus.PAID) {
      return BookingStatus.CONFIRMED;
    }
    if (method === 'instapay' && paymentStatus === PaymentStatus.UNPAID) {
      return BookingStatus.NEEDS_CONFIRMATION;
    }
    if (
      ['cash_on_arrival', 'card_on_arrival'].includes(method || '') &&
      paymentStatus === PaymentStatus.UNPAID
    ) {
      return BookingStatus.PENDING;
    }

    return undefined;
  }

  private toFrontendAppointmentStatus(status?: string | null) {
    if (!status) {
      return null;
    }

    const upper = String(status).toUpperCase();
    const map: Record<string, string> = {
      PENDING: 'pending',
      NEEDS_CONFIRMATION: 'need_confirm',
      CONFIRMED: 'confirmed',
      ATTENDED: 'attended',
      COMPLETED: 'attended',
      CANCELLED: 'cancelled',
      NO_SHOW: 'no_show',
    };

    return map[upper] || String(status).toLowerCase();
  }

  private toFrontendPaymentMethod(method?: string | null) {
    if (!method) {
      return null;
    }

    return this.normalizePaymentMethodInput(method) || null;
  }

  private toFrontendPaymentStatus(
    paymentStatus?: string | null,
    paymentMethod?: string | null,
    bookingStatus?: string | null,
  ) {
    if (!paymentStatus) {
      return null;
    }

    const upper = String(paymentStatus).toUpperCase();
    const method = this.toFrontendPaymentMethod(paymentMethod);
    const status = this.toFrontendAppointmentStatus(bookingStatus);

    if (upper === 'PAID') {
      return 'paid';
    }
    if (upper === 'UNPAID') {
      if (status === 'need_confirm' || method === 'instapay') {
        return 'need_confirm';
      }
      return 'unpaid';
    }
    if (upper === 'REFUNDED') {
      return 'unpaid';
    }
    if (upper === 'PARTIALLY_PAID') {
      return 'unpaid';
    }

    return String(paymentStatus).toLowerCase();
  }

  private buildBookingReference(id: string) {
    return `BK-${id.slice(-8).toUpperCase()}`;
  }

  private humanizeToken(value?: string | null) {
    if (!value) return 'N/A';
    return String(value)
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  private formatBookingDateTime(value: Date | string, timezone: string) {
    const date = value instanceof Date ? value : new Date(value);
    try {
      return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: timezone,
      }).format(date);
    } catch {
      return date.toISOString();
    }
  }

  private buildBookingEmailContext(booking: any, business: any) {
    const timezone = business?.timezone || 'UTC';
    const startTimeLabel = this.formatBookingDateTime(booking.startTime, timezone);
    const durationMinutes = Math.max(
      1,
      Math.round(
        (new Date(booking.endTime).getTime() -
          new Date(booking.startTime).getTime()) /
          60000,
      ),
    );
    const customerName =
      booking.customerName ||
      `${booking.user?.firstName || ''} ${booking.user?.lastName || ''}`.trim() ||
      'Customer';
    const paymentMethod =
      this.toFrontendPaymentMethod(booking.paymentMethod) || booking.paymentMethod;

    return {
      bookingReference: this.buildBookingReference(booking.id),
      businessName: business?.name || 'Business',
      branchName: booking.branch?.name || 'N/A',
      branchAddress: booking.branch?.address || 'N/A',
      serviceName: booking.service?.name || 'Service',
      sessionName: booking.session?.name || null,
      staffName: booking.resource?.name || null,
      roomName: booking.asset?.name || null,
      customerName,
      customerEmail: booking.customerEmail || booking.user?.email || null,
      customerPhone: booking.customerPhone || booking.user?.mobile || null,
      startTimeLabel,
      timezoneLabel: timezone,
      durationLabel: `${durationMinutes} minutes`,
      partySize: booking.partySize || 1,
      statusLabel: this.humanizeToken(booking.status),
      paymentStatusLabel: this.humanizeToken(booking.paymentStatus),
      paymentMethodLabel: paymentMethod
        ? this.humanizeToken(paymentMethod)
        : 'Not specified',
      paymentReference: booking.paymentReference || null,
      notes: booking.notes || null,
    };
  }

  private async sendBookingCreatedEmails(booking: any, settings?: any) {
    try {
      const businessId = booking.branch?.businessId;
      if (!businessId) {
        return;
      }

      const [business, admins] = await Promise.all([
        this.prisma.business.findUnique({
          where: { id: businessId },
          select: {
            id: true,
            name: true,
            email: true,
            timezone: true,
          },
        }),
        this.prisma.admin.findMany({
          where: { businessId, verified: true },
          select: { email: true },
        }),
      ]);

      if (!business) {
        return;
      }

      const context = this.buildBookingEmailContext(booking, business);
      const customerRecipient = context.customerEmail;
      const businessEmailEnabled =
        settings?.notificationSettings?.newBookingAlert?.email !== false;

      const businessRecipients = Array.from(
        new Set(
          [...admins.map((admin) => admin.email), business.email]
            .filter((email): email is string => Boolean(email))
            .map((email) => email.toLowerCase()),
        ),
      );

      const tasks: Promise<void>[] = [];
      if (customerRecipient) {
        tasks.push(
          this.mailService.sendBookingConfirmationEmail(customerRecipient, context),
        );
      }
      if (businessEmailEnabled) {
        for (const recipient of businessRecipients) {
          tasks.push(
            this.mailService.sendBookingBusinessAlertEmail(recipient, context),
          );
        }
      }

      const results = await Promise.allSettled(tasks);
      const failures = results.filter((result) => result.status === 'rejected');
      if (failures.length > 0) {
        this.logger.warn(
          `Booking ${booking.id} created but ${failures.length} email(s) failed to send`,
        );
      }
    } catch (error: any) {
      // Booking must not fail if email dispatch fails.
      this.logger.warn(
        `Booking ${booking.id} created but email dispatch failed: ${error?.message || error}`,
      );
    }
  }

  private didTransitionToCancelled(
    previousStatus: BookingStatus | string | null | undefined,
    nextStatus: BookingStatus | string | null | undefined,
  ) {
    const prev = String(previousStatus || '').toUpperCase();
    const next = String(nextStatus || '').toUpperCase();
    return prev !== BookingStatus.CANCELLED && next === BookingStatus.CANCELLED;
  }

  private toUtcLabel(dateInput: Date | string) {
    const date = new Date(dateInput);
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    const hours = String(date.getUTCHours()).padStart(2, '0');
    const minutes = String(date.getUTCMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes} UTC`;
  }

  private buildBookingClickAction(
    bookingId: string,
    recipientType: 'customer' | 'business',
  ) {
    const sharedBase = process.env.PUSH_BOOKING_CLICK_ACTION_BASE || '';
    const recipientBase =
      recipientType === 'business'
        ? process.env.PUSH_ADMIN_BOOKING_CLICK_ACTION_BASE || ''
        : process.env.PUSH_CUSTOMER_BOOKING_CLICK_ACTION_BASE || '';

    const base = (
      recipientBase ||
      sharedBase ||
      process.env.PUBLIC_APP_DOMAIN ||
      'https://zerv.app'
    ).replace(/\/+$/, '');

    const defaultPath =
      recipientType === 'business'
        ? `/en/apps/bookly/bookings/${bookingId}`
        : `/bookings/${bookingId}`;

    return `${base}${defaultPath}`;
  }

  private buildCancellationPushData(
    booking: any,
    businessId: string,
    recipientType: 'customer' | 'business',
  ) {
    const bookingId = String(booking.id || '');
    const clickAction = this.buildBookingClickAction(bookingId, recipientType);

    return {
      type: 'BOOKING_CANCELLED',
      bookingId,
      businessId: String(businessId || ''),
      branchId: String(booking.branchId || ''),
      serviceId: String(booking.serviceId || ''),
      startTime: booking.startTime
        ? new Date(booking.startTime).toISOString()
        : new Date().toISOString(),
      status: BookingStatus.CANCELLED,
      click_action: clickAction,
    };
  }

  private getBookingCustomerName(booking: any) {
    if (booking.customerName) {
      return booking.customerName;
    }
    const fullName = `${booking.user?.firstName || ''} ${booking.user?.lastName || ''}`.trim();
    return fullName || 'Customer';
  }

  private getCancellationMessageContext(booking: any, businessName: string) {
    const serviceName = booking.service?.name || 'booking';
    const when = this.toUtcLabel(booking.startTime);
    const customerName = this.getBookingCustomerName(booking);

    return {
      customerTitle: 'Booking cancelled',
      customerBody: `Your ${serviceName} on ${when} at ${businessName} was cancelled.`,
      businessTitle: 'Booking cancelled',
      businessBody: `${customerName} cancelled ${serviceName} on ${when}.`,
    };
  }

  private async dispatchCancellationPushIfNeeded(
    previousStatus: BookingStatus | string | null | undefined,
    booking: any,
  ) {
    if (!this.didTransitionToCancelled(previousStatus, booking?.status)) {
      return;
    }

    try {
      const branch = await this.prisma.branch.findUnique({
        where: { id: booking.branchId },
        select: {
          id: true,
          businessId: true,
        },
      });

      if (!branch?.businessId) {
        return;
      }

      const settings = await this.getBusinessSettings(booking.branchId);
      const pushEnabled =
        settings?.notificationSettings?.cancellationAlert?.push === true;
      if (!pushEnabled) {
        return;
      }

      const business = await this.prisma.business.findUnique({
        where: { id: branch.businessId },
        select: { id: true, name: true },
      });
      const businessName = business?.name || 'the business';
      const message = this.getCancellationMessageContext(booking, businessName);
      const customerData = this.buildCancellationPushData(
        booking,
        branch.businessId,
        'customer',
      );
      const businessData = this.buildCancellationPushData(
        booking,
        branch.businessId,
        'business',
      );

      const tasks: Promise<any>[] = [];

      if (booking.userId) {
        const customerTokens = await this.notificationService.getActiveTokensForUser(
          booking.userId,
        );
        if (customerTokens.length > 0) {
          tasks.push(
            this.pushNotificationService.sendToPushTokens(
              customerTokens,
              {
                title: message.customerTitle,
                body: message.customerBody,
                data: customerData,
              },
              {
                bookingId: booking.id,
                recipientType: 'customer',
              },
            ),
          );
        }

        tasks.push(
          this.notificationService.createUserNotification(
            booking.userId,
            message.customerTitle,
            message.customerBody,
            'BOOKING',
          ),
        );
      }

      const businessTokens =
        await this.notificationService.getActiveTokensForBusinessAdmins(
          branch.businessId,
        );
      if (businessTokens.length > 0) {
        tasks.push(
          this.pushNotificationService.sendToPushTokens(
            businessTokens,
            {
              title: message.businessTitle,
              body: message.businessBody,
              data: businessData,
            },
            {
              bookingId: booking.id,
              recipientType: 'business',
            },
          ),
        );
      }

      tasks.push(
        this.notificationService.createBusinessNotification(
          branch.businessId,
          message.businessTitle,
          message.businessBody,
          'BOOKING',
        ),
      );

      await Promise.allSettled(tasks);
    } catch (error: any) {
      this.logger.warn(
        `Cancellation push dispatch failed for booking ${booking?.id}: ${error?.message || error}`,
      );
    }
  }

  private async ensureBranchActive(branchId: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, isActive: true },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }
    if (!branch.isActive) {
      throw new BadRequestException('Selected branch is inactive');
    }
  }

  private getMatchedFields(booking: any, search?: string) {
    const term = (search || '').trim().toLowerCase();
    if (!term) {
      return [];
    }

    const fields = new Set<string>();
    const bookingReference = this.buildBookingReference(booking.id);
    const customerName =
      booking.customerName ||
      `${booking.user?.firstName || ''} ${booking.user?.lastName || ''}`.trim();

    if (
      booking.id?.toLowerCase().includes(term) ||
      bookingReference.toLowerCase().includes(term)
    ) {
      fields.add('Ref');
    }
    if (customerName?.toLowerCase().includes(term)) {
      fields.add('Name');
    }
    if (booking.customerPhone?.toLowerCase().includes(term)) {
      fields.add('Phone');
    }
    if (
      booking.customerEmail?.toLowerCase().includes(term) ||
      booking.user?.email?.toLowerCase().includes(term)
    ) {
      fields.add('Email');
    }
    if (
      booking.resource?.type === 'STAFF' &&
      booking.resource?.name?.toLowerCase().includes(term)
    ) {
      fields.add('Staff');
    }
    if (booking.service?.name?.toLowerCase().includes(term)) {
      fields.add('Service');
    }

    return Array.from(fields);
  }

  private enrichBookingResponse(booking: any, search?: string) {
    const paymentMethod = this.toFrontendPaymentMethod(booking.paymentMethod);
    const paymentReference = booking.paymentReference || null;
    const customerName =
      booking.customerName ||
      `${booking.user?.firstName || ''} ${booking.user?.lastName || ''}`.trim() ||
      null;
    const addonItems = Array.isArray(booking.addons)
      ? booking.addons.map((item: any) => ({
          id: item.id,
          addonId: item.addonId,
          name: item.addon?.name || null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
        }))
      : [];
    const addonsTotal = addonItems.reduce(
      (sum: number, item: any) => sum + Number(item.totalPrice || 0),
      0,
    );

    const isStaffResource = booking.resource?.type === 'STAFF';
    const isAssetResource = booking.resource?.type === 'ASSET';

    return {
      ...booking,
      bookingReference: this.buildBookingReference(booking.id),
      appointmentStatus: this.toFrontendAppointmentStatus(booking.status),
      paymentStatusRaw: booking.paymentStatus || null,
      paymentStatus: this.toFrontendPaymentStatus(
        booking.paymentStatus,
        booking.paymentMethod,
        booking.status,
      ),
      paymentMethodRaw: booking.paymentMethod || null,
      paymentMethod,
      paymentReference,
      instapayReference: paymentMethod === 'instapay' ? paymentReference : null,
      customerName,
      customerEmail: booking.customerEmail || booking.user?.email || null,
      customerPhone: booking.customerPhone || booking.user?.mobile || null,
      staffId: isStaffResource ? booking.resourceId || null : null,
      staffName: isStaffResource ? booking.resource?.name || null : null,
      roomId:
        booking.assetId ||
        (isAssetResource ? (booking.resourceId as string | null) : null),
      roomName:
        booking.asset?.name || (isAssetResource ? booking.resource?.name || null : null),
      sessionId: booking.sessionId || null,
      partySize: booking.partySize || 1,
      addons: addonItems,
      addonsTotal,
      matchedFields: this.getMatchedFields(booking, search),
    };
  }

  private timeStringFromDate(date: Date) {
    const h = String(date.getUTCHours()).padStart(2, '0');
    const m = String(date.getUTCMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  private async findAvailableAssetById(
    assetId: string,
    startTime: Date,
    endTime: Date,
    requiredQuantity: number = 1,
  ) {
    const asset = await this.prisma.resource.findUnique({
      where: { id: assetId },
      include: {
        assetBookings: {
          where: {
            status: { notIn: [BookingStatus.CANCELLED] },
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        },
      },
    });

    if (!asset || asset.type !== 'ASSET' || !asset.isActive) {
      return null;
    }

    const currentBookings = asset.assetBookings?.length || 0;
    const availableCapacity = asset.maxConcurrent - currentBookings;
    if (availableCapacity < requiredQuantity) {
      return null;
    }

    return asset;
  }

  private async findAssignedAssetForStaff(
    staffId: string,
    branchId: string,
    startTime: Date,
    endTime: Date,
    requiredSubType?: string,
    requiredQuantity: number = 1,
  ) {
    const dayOfWeek = startTime.getUTCDay();
    const start = this.timeStringFromDate(startTime);
    const end = this.timeStringFromDate(endTime);

    const assignment = await this.prisma.resourceAssignment.findFirst({
      where: {
        staffId,
        dayOfWeek,
        startTime: { lte: start },
        endTime: { gte: end },
        asset: {
          branchId,
          ...(requiredSubType ? { subType: requiredSubType as any } : {}),
          isActive: true,
        },
      },
      include: { asset: true },
      orderBy: { startTime: 'asc' },
    });

    if (!assignment?.asset) {
      return null;
    }

    return this.findAvailableAssetById(
      assignment.asset.id,
      startTime,
      endTime,
      requiredQuantity,
    );
  }

  private async resolveAssetAssignment(params: {
    branchId: string;
    staffId?: string | null;
    preferredRoomId?: string | null;
    startTime: Date;
    endTime: Date;
    requirements: Array<{ subType: string; quantity: number }>;
  }) {
    const {
      branchId,
      staffId,
      preferredRoomId,
      startTime,
      endTime,
      requirements,
    } = params;
    const primaryRequirement = requirements[0];

    if (preferredRoomId) {
      const preferred = await this.findAvailableAssetById(
        preferredRoomId,
        startTime,
        endTime,
        primaryRequirement?.quantity || 1,
      );
      if (!preferred || preferred.branchId !== branchId) {
        throw new ConflictException(
          'Selected room is not available for the requested time slot',
        );
      }
      if (
        primaryRequirement?.subType &&
        preferred.subType !== primaryRequirement.subType
      ) {
        throw new BadRequestException(
          `Selected room does not satisfy required type ${primaryRequirement.subType}`,
        );
      }
      return preferred.id;
    }

    if (staffId) {
      const assigned = await this.findAssignedAssetForStaff(
        staffId,
        branchId,
        startTime,
        endTime,
        primaryRequirement?.subType,
        primaryRequirement?.quantity || 1,
      );
      if (assigned) {
        return assigned.id;
      }
    }

    if (requirements.length === 0) {
      return null;
    }

    for (const requirement of requirements) {
      const available = await this.findAvailableAsset(
        branchId,
        requirement.subType,
        startTime,
        endTime,
        requirement.quantity,
      );
      if (!available) {
        throw new ConflictException(
          `No available ${requirement.subType} for the requested time slot`,
        );
      }
      return available.id;
    }

    return null;
  }

  private async ensureDynamicResource(resourceId: string, startDateTime: Date) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
    });
    if (!resource) {
      throw new NotFoundException('Resource not found');
    }

    const effectiveMode = this.getEffectiveBookingModeAtDate(
      resource as any,
      startDateTime,
    );

    if (effectiveMode === 'STATIC') {
      throw new BadRequestException(
        'This resource uses STATIC booking mode. Please select a specific session to book.',
      );
    }
  }

  private async resolveBookableStaffSlot(
    serviceId: string,
    branchId: string,
    startDateTime: Date,
    preferredStaffId?: string | null,
  ) {
    const availability = await this.getAvailability({
      serviceId,
      branchId,
      date: startDateTime.toISOString().split('T')[0],
      resourceId: preferredStaffId || undefined,
    });

    const matchingSlot = availability.find(
      (slot) =>
        !slot.sessionId &&
        slot.resourceType !== 'ASSET' &&
        new Date(slot.startTime).getTime() === startDateTime.getTime(),
    );

    if (!matchingSlot?.resourceId) {
      throw new ConflictException(
        preferredStaffId
          ? 'Selected staff is not available for the requested time slot'
          : 'No available staff for the requested time slot',
      );
    }

    return matchingSlot.resourceId;
  }

  private async getServiceBookingModel(
    serviceId: string,
    branchId: string,
  ): Promise<'STAFF' | 'ASSET_ONLY'> {
    const [staffCount, assetCount] = await Promise.all([
      this.prisma.resource.count({
        where: {
          branchId,
          type: 'STAFF',
          isActive: true,
          services: { some: { id: serviceId } },
        },
      }),
      this.prisma.resource.count({
        where: {
          branchId,
          type: 'ASSET',
          isActive: true,
          services: { some: { id: serviceId } },
        },
      }),
    ]);

    if (staffCount > 0) {
      return 'STAFF';
    }
    if (assetCount > 0) {
      return 'ASSET_ONLY';
    }

    throw new NotFoundException(
      'No resources available for this service at this branch',
    );
  }

  private async resolveAssetOnlySlot(
    serviceId: string,
    branchId: string,
    startDateTime: Date,
    serviceDuration: number,
    preferredRoomId?: string | null,
  ) {
    const endDateTime = new Date(
      startDateTime.getTime() + serviceDuration * 60000,
    );

    if (preferredRoomId) {
      const preferred = await this.prisma.resource.findFirst({
        where: {
          id: preferredRoomId,
          branchId,
          type: 'ASSET',
          isActive: true,
          services: { some: { id: serviceId } },
        },
      });
      if (!preferred) {
        throw new BadRequestException(
          'Selected room is not linked to this service at the selected branch',
        );
      }

      const available = await this.findAvailableAssetById(
        preferredRoomId,
        startDateTime,
        endDateTime,
      );
      if (!available) {
        throw new ConflictException(
          'Selected room is not available for the requested time slot',
        );
      }

      return preferredRoomId;
    }

    const date = startDateTime.toISOString().split('T')[0];
    const availability = await this.getAvailability({
      serviceId,
      branchId,
      date,
    });
    const slot = availability.find(
      (item) =>
        !item.sessionId &&
        item.resourceType === 'ASSET' &&
        item.resourceId &&
        new Date(item.startTime).getTime() === startDateTime.getTime(),
    );

    if (!slot?.resourceId) {
      throw new ConflictException('No available room for the requested time slot');
    }

    return slot.resourceId;
  }

  async getAvailability(dto: GetAvailabilityDto): Promise<TimeSlot[]> {
    const { serviceId, branchId, date, resourceId } = dto;
    await this.ensureBranchActive(branchId);
    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    // Fetch Service to check constraints (linked resources) and resource requirements
    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resources: true, resourceRequirements: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    // Prepare filter conditions for nested relations to avoid over-fetching
    const dayFilter = { dayOfWeek };
    const dateFilter = {
      date: {
        gte: new Date(targetDate.setHours(0, 0, 0, 0)),
        lt: new Date(targetDate.setHours(23, 59, 59, 999)),
      },
    };
    const bookingFilter = {
      startTime: {
        gte: new Date(date + 'T00:00:00.000Z'),
        lt: new Date(date + 'T23:59:59.999Z'),
      },
      status: { notIn: [BookingStatus.CANCELLED] },
    };

    // Fetch Resources with Schedules, Bookings, Assignments, AND Sessions
    const resources = await this.prisma.resource.findMany({
      where: {
        id: resourceId || undefined,
        branchId,
        services: { some: { id: serviceId } },
      },
      include: {
        schedules: { where: dayFilter },
        breaks: { where: dayFilter },
        exceptions: { where: dateFilter },
        staffBookings: { where: bookingFilter },
        assetBookings: { where: bookingFilter },
        // Include Sessions for STATIC mode resources
        sessions: {
          where: {
            isActive: true,
            OR: [
              { dayOfWeek }, // Recurring session on this day
              {
                date: {
                  gte: new Date(date + 'T00:00:00.000Z'),
                  lt: new Date(date + 'T23:59:59.999Z'),
                },
              }, // One-time session on this date
            ],
          },
          include: {
            bookings: { where: bookingFilter },
          },
        },
        // Include Assignments where Staff is assigned to an Asset for this day
        staffAssignments: {
          where: dayFilter,
          include: {
            asset: {
              include: {
                assetBookings: { where: bookingFilter },
                schedules: { where: dayFilter },
                breaks: { where: dayFilter },
                exceptions: { where: dateFilter },
                // Include all assignments for this asset to check other staff usage
                staffAssignments: {
                  where: dayFilter,
                  include: {
                    staff: {
                      include: {
                        staffBookings: { where: bookingFilter },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    } as any);

    if (resources.length === 0) {
      throw new NotFoundException(
        'No resources available for this service at this branch',
      );
    }

    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      include: {
        schedules: { where: dayFilter },
        breaks: { where: dayFilter },
        exceptions: { where: dateFilter },
      },
    });

    // Fetch business settings for buffer time and overbooking
    const settings = await this.getBusinessSettings(branchId);
    const bufferTime =
      settings?.schedulingSettings?.bufferTimeBetweenBookings || 0;
    const schedulingSettings = settings?.schedulingSettings || {};
    const businessWideExceptions = (
      settings?.calendarSettings?.businessWideExceptions || []
    )
      .map((exception: any) => ({
        ...exception,
        date: new Date(exception.date),
      }))
      .filter((exception: any) => {
        const exceptionDate = new Date(exception.date);
        return (
          exceptionDate >= new Date(date + 'T00:00:00.000Z') &&
          exceptionDate <= new Date(date + 'T23:59:59.999Z')
        );
      });

    const allSlots: TimeSlot[] = [];

    for (const resource of resources) {
      // Get effective booking mode considering pending transitions
      const effectiveMode = this.getEffectiveBookingModeAtDate(
        resource as any,
        new Date(date),
      );

      // Check if resource is STATIC or DYNAMIC mode at the booking date
      if (effectiveMode === 'STATIC') {
        // STATIC MODE: Return pre-defined sessions (with overbooking support)
        const sessionSlots = this.getSessionSlotsForResource(
          resource as any,
          date,
          schedulingSettings,
        );
        allSlots.push(...sessionSlots);
      } else {
        // DYNAMIC MODE: Generate slots based on schedules with buffer time
        const slots = this.calculateSlotsForResource(
          resource,
          branch,
          service.duration,
          dayOfWeek,
          date,
          bufferTime,
          businessWideExceptions,
        );
        allSlots.push(...slots);
      }
    }

    // Filter by service-level resource requirements (e.g., requires ROOM)
    let filteredSlots = allSlots;
    if ((service as any).resourceRequirements?.length > 0) {
      filteredSlots = await this.filterByResourceRequirements(
        allSlots,
        (service as any).resourceRequirements,
        branchId,
        date,
      );
    }

    if (service.maxConcurrent) {
      return this.filterByServiceCapacity(
        filteredSlots,
        serviceId,
        branchId,
        date,
        service.maxConcurrent,
      );
    }

    return filteredSlots;
  }

  /**
   * For STATIC mode resources: Get pre-defined sessions as bookable slots
   */
  private getSessionSlotsForResource(
    resource: any,
    date: string,
    schedulingSettings: any = {},
  ): TimeSlot[] {
    const slots: TimeSlot[] = [];

    if (!resource.sessions || resource.sessions.length === 0) {
      return slots;
    }

    for (const session of resource.sessions) {
      // Check if session has capacity available (with overbooking support)
      const currentBookings = session.bookings?.length || 0;
      const baseCapacity = session.maxParticipants;
      const effectiveCapacity = this.getEffectiveSessionCapacity(
        baseCapacity,
        schedulingSettings,
      );
      const availableSpots = effectiveCapacity - currentBookings;

      if (availableSpots > 0) {
        slots.push({
          startTime: `${date}T${session.startTime}:00.000Z`,
          endTime: `${date}T${session.endTime}:00.000Z`,
          resourceId: resource.id,
          resourceName: resource.name,
          resourceType: resource.type,
          // Extended info for STATIC sessions
          sessionId: session.id,
          sessionName: session.name,
          maxParticipants: effectiveCapacity,
          currentParticipants: currentBookings,
          availableSpots,
          price: session.price,
        } as any);
      }
    }

    return slots;
  }

  private calculateSlotsForResource(
    resource: any,
    branch: any,
    serviceDuration: number,
    dayOfWeek: number,
    date: string,
    bufferTimeMinutes: number = 0,
    businessWideExceptions: any[] = [],
  ): TimeSlot[] {
    const resourceExceptions = resource.exceptions || [];
    const branchExceptions = branch?.exceptions || [];

    const wholeDayException =
      resourceExceptions.find((e) => !e.startTime && !e.endTime) ||
      branchExceptions.find((e) => !e.startTime && !e.endTime) ||
      businessWideExceptions.find((e) => !e.startTime && !e.endTime);

    if (wholeDayException && !wholeDayException.isAvailable) {
      return [];
    }

    const schedules =
      resource.schedules.length > 0
        ? resource.schedules
        : branch?.schedules || [];

    console.log(
      `[DEBUG] Resource ${resource.name} has ${schedules.length} schedules. Branch fallback: ${!!branch?.schedules?.length}`,
    );

    if (schedules.length === 0) {
      return [];
    }

    const breaks = [...resource.breaks, ...(branch?.breaks || [])];

    const findExceptionForSlot = (slotStart: string, slotEnd: string) => {
      const overlaps = (exception: any) =>
        exception.startTime &&
        exception.endTime &&
        this.timesOverlap(slotStart, slotEnd, exception.startTime, exception.endTime);

      return (
        resourceExceptions.find(overlaps) ||
        branchExceptions.find(overlaps) ||
        businessWideExceptions.find(overlaps) ||
        null
      );
    };

    const slots: TimeSlot[] = [];
    const slotInterval = resource.slotInterval || 30;
    const slotDuration = resource.slotDuration || serviceDuration;
    // Effective slot spacing accounts for buffer time between bookings
    const effectiveInterval = Math.max(slotInterval, slotDuration + bufferTimeMinutes);

    for (const schedule of schedules) {
      const workStart = this.timeToMinutes(schedule.startTime);
      const workEnd = this.timeToMinutes(schedule.endTime);

      console.log(
        `[DEBUG] Processing Schedule: ${schedule.startTime}-${schedule.endTime} (${workStart}-${workEnd})`,
      );

      let currentTime = workStart;

      while (currentTime + slotDuration <= workEnd) {
        const slotStart = this.minutesToTime(currentTime);
        const slotEnd = this.minutesToTime(currentTime + slotDuration);

        const overlapsBreak = breaks.some((b) =>
          this.timesOverlap(slotStart, slotEnd, b.startTime, b.endTime),
        );

        const effectiveException = findExceptionForSlot(slotStart, slotEnd);
        const overlapsException = !!effectiveException && !effectiveException.isAvailable;

        const overlapsBooking = this.checkBookingOverlap(
          resource,
          date,
          slotStart,
          slotEnd,
        );

        // Dynamic Assignment Check
        // If Staff has an assignment covering this slot, check the Assigned Asset's availability
        let assetConflict = false;
        if (resource.staffAssignments && resource.staffAssignments.length > 0) {
          // Find assignment covering this slot
          const assignment = resource.staffAssignments.find((a) =>
            this.timesOverlap(slotStart, slotEnd, a.startTime, a.endTime),
          );

          if (assignment && assignment.asset) {
            const asset = assignment.asset;

            // 1. Check Asset Bookings (Direct bookings of the room)
            const assetOverlapsBooking = this.checkBookingOverlap(
              asset, // Pass the nested asset object which has bookings included
              date,
              slotStart,
              slotEnd,
            );

            if (assetOverlapsBooking) {
              assetConflict = true;
            }

            // 2. Check Implicit Occupancy (Other staff assigned to this room who are booked)
            if (!assetConflict && asset.staffAssignments) {
              const otherStaffUsingRoom = asset.staffAssignments.filter(
                (sa) =>
                  sa.staffId !== resource.id && // Not me
                  this.timesOverlap(
                    slotStart,
                    slotEnd,
                    sa.startTime,
                    sa.endTime,
                  ), // Overlapping assignment
              );

              for (const sa of otherStaffUsingRoom) {
                if (sa.staff) {
                  const staffIsBooked = this.checkBookingOverlap(
                    sa.staff,
                    date,
                    slotStart,
                    slotEnd,
                  );
                  if (staffIsBooked) {
                    assetConflict = true;
                    // console.log(`[DEBUG] Asset ${asset.name} is occupied by ${sa.staff.name}`);
                    break;
                  }
                }
              }
            }
          }
        }

        if (
          !overlapsBreak &&
          !overlapsException &&
          !overlapsBooking &&
          !assetConflict
        ) {
          slots.push({
            startTime: `${date}T${slotStart}:00.000Z`,
            endTime: `${date}T${slotEnd}:00.000Z`,
            resourceId: resource.id,
            resourceName: resource.name,
            resourceType: resource.type,
          });
        }

        currentTime += effectiveInterval;
      }
    }

    return slots;
  }

  private checkBookingOverlap(
    resource: any,
    date: string,
    slotStart: string,
    slotEnd: string,
  ): boolean {
    const slotStartFull = new Date(`${date}T${slotStart}:00.000Z`);
    const slotEndFull = new Date(`${date}T${slotEnd}:00.000Z`);

    // Pick the booking relation by resource type. Using truthy fallback is wrong here
    // because an empty array is truthy and can mask the relevant relation.
    const bookings =
      resource.type === 'ASSET'
        ? resource.assetBookings || resource.bookings || []
        : resource.staffBookings || resource.bookings || [];

    if (resource.type === 'ASSET') {
      const overlappingBookings = bookings.filter((b) => {
        const bookingStart = new Date(b.startTime);
        const bookingEnd = new Date(b.endTime);
        return bookingStart < slotEndFull && bookingEnd > slotStartFull;
      });
      return overlappingBookings.length >= resource.maxConcurrent;
    }

    return bookings.some((b) => {
      const bookingStart = new Date(b.startTime);
      const bookingEnd = new Date(b.endTime);
      return bookingStart < slotEndFull && bookingEnd > slotStartFull;
    });
  }

  private async filterByServiceCapacity(
    slots: TimeSlot[],
    serviceId: string,
    branchId: string,
    date: string,
    maxConcurrent: number,
  ): Promise<TimeSlot[]> {
    const filteredSlots: TimeSlot[] = [];

    for (const slot of slots) {
      const existingBookings = await this.prisma.booking.count({
        where: {
          serviceId,
          branchId,
          status: { notIn: [BookingStatus.CANCELLED] },
          startTime: { lt: new Date(slot.endTime) },
          endTime: { gt: new Date(slot.startTime) },
        },
      });

      if (existingBookings < maxConcurrent) {
        filteredSlots.push(slot);
      }
    }

    return filteredSlots;
  }

  /**
   * Filter slots based on service resource requirements (e.g., requires ROOM or EQUIPMENT)
   * Removes slots where no asset of the required subType is available
   */
  private async filterByResourceRequirements(
    slots: TimeSlot[],
    requirements: Array<{ subType: string; quantity: number }>,
    branchId: string,
    date: string,
  ): Promise<TimeSlot[]> {
    if (!requirements || requirements.length === 0) {
      return slots;
    }

    const filteredSlots: TimeSlot[] = [];

    for (const slot of slots) {
      let slotAvailable = true;

      for (const requirement of requirements) {
        const availableAsset = await this.findAvailableAsset(
          branchId,
          requirement.subType,
          new Date(slot.startTime),
          new Date(slot.endTime),
          requirement.quantity,
        );

        if (!availableAsset) {
          slotAvailable = false;
          break;
        }
      }

      if (slotAvailable) {
        filteredSlots.push(slot);
      }
    }

    return filteredSlots;
  }

  /**
   * Find an available asset of the given subType in the branch for the given time slot
   * Returns the asset if available, null otherwise
   */
  async findAvailableAsset(
    branchId: string,
    subType: string,
    startTime: Date,
    endTime: Date,
    requiredQuantity: number = 1,
  ): Promise<any | null> {
    // Find all assets of this subType in the branch
    const assets = await this.prisma.resource.findMany({
      where: {
        branchId,
        type: 'ASSET',
        subType: subType as any,
        isActive: true,
      },
      include: {
        assetBookings: {
          where: {
            status: { notIn: [BookingStatus.CANCELLED] },
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        },
      },
    });

    // Find an asset with available capacity
    for (const asset of assets) {
      const currentBookings = asset.assetBookings?.length || 0;
      const availableCapacity = asset.maxConcurrent - currentBookings;

      if (availableCapacity >= requiredQuantity) {
        return asset;
      }
    }

    return null;
  }

  private timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private minutesToTime(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
  }

  private timesOverlap(
    start1: string,
    end1: string,
    start2: string,
    end2: string,
  ): boolean {
    const s1 = this.timeToMinutes(start1);
    const e1 = this.timeToMinutes(end1);
    const s2 = this.timeToMinutes(start2);
    const e2 = this.timeToMinutes(end2);
    return s1 < e2 && e1 > s2;
  }

  // Helper to distinguish WHY a slot is unavailable
  private async checkAvailabilityDetails(
    serviceId: string,
    branchId: string,
    resourceId: string,
    startTime: Date,
    endTime: Date,
  ): Promise<string> {
    const dateStr = startTime.toISOString().split('T')[0];
    const dayOfWeek = startTime.getDay();
    const timeToMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

    // 1. Check if resource exists and gets schedule
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      include: {
        schedules: { where: { dayOfWeek } },
        breaks: { where: { dayOfWeek } },
        exceptions: {
          where: {
            date: {
              gte: new Date(new Date(dateStr).setHours(0, 0, 0, 0)),
              lt: new Date(new Date(dateStr).setHours(23, 59, 59, 999)),
            },
          },
        },
        staffBookings: {
          where: {
            startTime: { lt: endTime },
            endTime: { gt: startTime },
            status: { notIn: [BookingStatus.CANCELLED] },
          },
        },
        assetBookings: {
          where: {
            startTime: { lt: endTime },
            endTime: { gt: startTime },
            status: { notIn: [BookingStatus.CANCELLED] },
          },
        },
      },
    });

    if (!resource) return 'Resource not found';

    // 2. Check for Booking Collision
    const bookings = resource.type === 'ASSET' ? resource.assetBookings : resource.staffBookings;
    if (bookings.length > 0) {
      if (
        resource.type === 'ASSET' &&
        resource.maxConcurrent &&
        bookings.length < resource.maxConcurrent
      ) {
        // Asset has capacity, so not fully booked
      } else {
        return 'The requested time slot is already booked';
      }
    }

    // 3. Check Schedule Limits
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      include: { schedules: { where: { dayOfWeek } } },
    });

    const schedules =
      resource.schedules.length > 0
        ? resource.schedules
        : branch?.schedules || [];
    if (schedules.length === 0) return 'Resource is not working on this day';

    const startMinutes = timeToMinutes(startTime);
    const endMinutes = timeToMinutes(endTime);

    const withinSchedule = schedules.some((s) => {
      const schedStart = this.timeToMinutes(s.startTime);
      const schedEnd = this.timeToMinutes(s.endTime);
      return startMinutes >= schedStart && endMinutes <= schedEnd;
    });

    if (!withinSchedule)
      return 'The requested time slot is outside business hours';

    return 'The requested time slot is not available (break or other constraint)';
  }

  async createBooking(dto: CreateBookingDto, userId: string) {
    const { serviceId, branchId, startTime, notes, sessionId } = dto;
    await this.ensureBranchActive(branchId);
    const { staffId: preferredStaffId, roomId: preferredRoomId } =
      this.extractAssignmentPreference(dto);

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resourceRequirements: true },
    });
    if (!service) {
      throw new NotFoundException('Service not found');
    }

    // Fetch and enforce business settings
    const settings = await this.getBusinessSettings(branchId);
    const bookingPolicies = settings?.bookingPolicies || {};

    const startDateTime = new Date(startTime);

    // Validate booking lead time and max advance booking
    this.validateBookingTimePolicy(startDateTime, bookingPolicies);

    // If sessionId is provided, this is a STATIC mode booking
    if (sessionId) {
      const created = await this.createStaticModeBooking(
        sessionId,
        serviceId,
        branchId,
        startDateTime,
        notes,
        userId,
        dto.customerName,
        dto.customerEmail,
        dto.customerPhone,
        settings,
        preferredRoomId,
        dto.partySize,
        dto.addons,
      );
      await this.sendBookingCreatedEmails(created, settings);
      return created;
    }

    const bookingModel = await this.getServiceBookingModel(serviceId, branchId);
    let assignedResourceId: string | null = null;
    let assignedAssetId: string | null = null;
    const endDateTime = new Date(
      startDateTime.getTime() + service.duration * 60000,
    );

    if (bookingModel === 'STAFF') {
      if (preferredStaffId) {
        await this.ensureDynamicResource(preferredStaffId, startDateTime);
      }
      assignedResourceId = await this.resolveBookableStaffSlot(
        serviceId,
        branchId,
        startDateTime,
        preferredStaffId,
      );

      const requirements = (service as any).resourceRequirements || [];
      assignedAssetId = await this.resolveAssetAssignment({
        branchId,
        staffId: assignedResourceId,
        preferredRoomId,
        startTime: startDateTime,
        endTime: endDateTime,
        requirements,
      });
    } else {
      if (preferredStaffId) {
        throw new BadRequestException(
          'This service is asset-based and does not require staff selection',
        );
      }
      assignedAssetId = await this.resolveAssetOnlySlot(
        serviceId,
        branchId,
        startDateTime,
        service.duration,
        preferredRoomId,
      );
    }

    const initialStatus = this.getInitialBookingStatus(bookingPolicies);
    const booking = await this.prisma.booking.create({
      data: {
        userId,
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        assetId: assignedAssetId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: initialStatus as BookingStatus,
        customerName: dto.customerName,
        customerEmail: dto.customerEmail,
        customerPhone: dto.customerPhone,
        partySize: dto.partySize || 1,
      },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        addons: {
          include: { addon: true },
        },
      },
    });

    await this.applyBookingAddons(booking.id, serviceId, dto.addons);
    const bookingWithAddons = await this.prisma.booking.findUnique({
      where: { id: booking.id },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        addons: {
          include: { addon: true },
        },
      },
    });

    const finalBooking = bookingWithAddons || booking;
    await this.sendBookingCreatedEmails(finalBooking, settings);
    return this.enrichBookingResponse(finalBooking);
  }

  /**
   * Create a booking for STATIC mode resources (pre-defined sessions)
   */
  private async resolveStaticBookingPayload(
    sessionId: string,
    serviceId: string,
    branchId: string,
    startDateTime: Date,
    settings?: any,
    preferredRoomId?: string | null,
    excludeBookingId?: string,
  ) {
    const sessionStartOfDay = new Date(startDateTime);
    sessionStartOfDay.setUTCHours(0, 0, 0, 0);
    const sessionEndOfDay = new Date(startDateTime);
    sessionEndOfDay.setUTCHours(23, 59, 59, 999);

    // Fetch the session with its bookings
    const session = await (this.prisma as any).session.findUnique({
      where: { id: sessionId },
      include: {
        resource: true,
        service: true,
        bookings: {
          where: {
            status: { notIn: ['CANCELLED'] },
            id: excludeBookingId ? { not: excludeBookingId } : undefined,
            startTime: {
              gte: sessionStartOfDay,
              lte: sessionEndOfDay,
            },
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (!session.isActive) {
      throw new BadRequestException('This session is no longer available');
    }

    // Validate the session belongs to the correct branch
    if (session.resource.branchId !== branchId) {
      throw new BadRequestException('Session does not belong to this branch');
    }

    // Check capacity (with overbooking support)
    const currentBookings = session.bookings?.length || 0;
    const baseCapacity = session.maxParticipants;
    const effectiveCapacity = this.getEffectiveSessionCapacity(
      baseCapacity,
      settings?.schedulingSettings || {},
    );

    if (currentBookings >= effectiveCapacity) {
      throw new BadRequestException(
        `This session is fully booked (${currentBookings}/${effectiveCapacity} spots taken)`,
      );
    }

    // Calculate end time from session times
    const dateStr = startDateTime.toISOString().split('T')[0];
    const sessionStartTime = new Date(`${dateStr}T${session.startTime}:00.000Z`);
    const sessionEndTime = new Date(`${dateStr}T${session.endTime}:00.000Z`);

    // Use session's service if not specified
    const finalServiceId = session.serviceId || serviceId;
    const finalService = await this.prisma.service.findUnique({
      where: { id: finalServiceId },
      include: { resourceRequirements: true },
    });
    if (!finalService) {
      throw new NotFoundException('Service not found for the selected session');
    }

    let sessionResourceId: string | null = session.resourceId;
    let assignedAssetId: string | null = null;
    if (session.resource?.type === 'ASSET') {
      if (preferredRoomId && preferredRoomId !== session.resourceId) {
        throw new BadRequestException(
          'Selected room does not match the selected session resource',
        );
      }
      sessionResourceId = null;
      assignedAssetId = session.resourceId;
    } else {
      assignedAssetId = await this.resolveAssetAssignment({
        branchId,
        staffId: session.resourceId,
        preferredRoomId,
        startTime: sessionStartTime,
        endTime: sessionEndTime,
        requirements: (finalService as any).resourceRequirements || [],
      });
    }

    return {
      finalServiceId,
      sessionResourceId,
      assignedAssetId,
      sessionStartTime,
      sessionEndTime,
      session,
    };
  }

  /**
   * Create a booking for STATIC mode resources (pre-defined sessions)
   */
  private async createStaticModeBooking(
    sessionId: string,
    serviceId: string,
    branchId: string,
    startDateTime: Date,
    notes: string | undefined,
    userId?: string | null,
    customerName?: string,
    customerEmail?: string,
    customerPhone?: string,
    settings?: any,
    preferredRoomId?: string | null,
    partySize?: number,
    addons?: Array<{ addonId: string; quantity?: number }>,
  ) {
    const {
      finalServiceId,
      sessionResourceId,
      assignedAssetId,
      sessionStartTime,
      sessionEndTime,
      session,
    } = await this.resolveStaticBookingPayload(
      sessionId,
      serviceId,
      branchId,
      startDateTime,
      settings,
      preferredRoomId,
    );

    const bookingPolicies = settings?.bookingPolicies || {};
    const initialStatus = this.getInitialBookingStatus(bookingPolicies);

    const booking = await this.prisma.booking.create({
      data: {
        userId,
        serviceId: finalServiceId,
        branchId,
        resourceId: sessionResourceId,
        assetId: assignedAssetId,
        sessionId: session.id,
        startTime: sessionStartTime,
        endTime: sessionEndTime,
        notes,
        status: initialStatus,
        customerName,
        customerEmail,
        customerPhone,
        partySize: partySize || 1,
      } as any,
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        addons: {
          include: { addon: true },
        },
      } as any,
    });

    await this.applyBookingAddons(booking.id, finalServiceId, addons);
    const bookingWithAddons = await this.prisma.booking.findUnique({
      where: { id: booking.id },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        addons: {
          include: { addon: true },
        },
      } as any,
    });

    return this.enrichBookingResponse(bookingWithAddons || booking);
  }

  // --- Guest Booking ---
  async createGuestBooking(dto: CreateGuestBookingDto) {
    const {
      serviceId,
      branchId,
      startTime,
      notes,
      customerName,
      customerEmail,
      customerPhone,
    } = dto;
    await this.ensureBranchActive(branchId);
    const { staffId: preferredStaffId, roomId: preferredRoomId } =
      this.extractAssignmentPreference(dto);

    // Fetch and enforce business settings
    const settings = await this.getBusinessSettings(branchId);
    const bookingPolicies = settings?.bookingPolicies || {};
    const customerSettings = settings?.customerSettings || {};

    // Check if guest checkout is allowed
    if (customerSettings.guestCheckout === false) {
      throw new BadRequestException(
        'Guest bookings are not allowed. Please create an account to book.',
      );
    }

    // Validate required customer fields
    if (customerSettings.requireEmail && !customerEmail) {
      throw new BadRequestException('Email is required for booking');
    }
    if (customerSettings.requirePhone && !customerPhone) {
      throw new BadRequestException('Phone number is required for booking');
    }

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resourceRequirements: true },
    });
    if (!service) throw new NotFoundException('Service not found');

    const startDateTime = new Date(startTime);

    // Validate booking lead time and max advance booking
    this.validateBookingTimePolicy(startDateTime, bookingPolicies);

    // If sessionId is provided, this is a STATIC mode booking
    if ((dto as any).sessionId) {
      const created = await this.createStaticModeBooking(
        (dto as any).sessionId,
        serviceId,
        branchId,
        startDateTime,
        notes,
        null, // no userId for guest
        customerName,
        customerEmail,
        customerPhone,
        settings,
        preferredRoomId,
        dto.partySize,
        dto.addons,
      );
      await this.sendBookingCreatedEmails(created, settings);
      return created;
    }

    const bookingModel = await this.getServiceBookingModel(serviceId, branchId);
    let assignedResourceId: string | null = null;
    let assignedAssetId: string | null = null;
    const endDateTime = new Date(
      startDateTime.getTime() + service.duration * 60000,
    );

    if (bookingModel === 'STAFF') {
      if (preferredStaffId) {
        await this.ensureDynamicResource(preferredStaffId, startDateTime);
      }
      assignedResourceId = await this.resolveBookableStaffSlot(
        serviceId,
        branchId,
        startDateTime,
        preferredStaffId,
      );

      const requirements = (service as any).resourceRequirements || [];
      assignedAssetId = await this.resolveAssetAssignment({
        branchId,
        staffId: assignedResourceId,
        preferredRoomId,
        startTime: startDateTime,
        endTime: endDateTime,
        requirements,
      });
    } else {
      if (preferredStaffId) {
        throw new BadRequestException(
          'This service is asset-based and does not require staff selection',
        );
      }
      assignedAssetId = await this.resolveAssetOnlySlot(
        serviceId,
        branchId,
        startDateTime,
        service.duration,
        preferredRoomId,
      );
    }

    const initialStatus = this.getInitialBookingStatus(bookingPolicies);

    const booking = await this.prisma.booking.create({
      data: {
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        assetId: assignedAssetId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: initialStatus as BookingStatus,
        customerName,
        customerEmail,
        customerPhone,
        bookedBy: 'guest',
        partySize: dto.partySize || 1,
      },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        addons: {
          include: { addon: true },
        },
      },
    });

    await this.applyBookingAddons(booking.id, serviceId, dto.addons);
    const bookingWithAddons = await this.prisma.booking.findUnique({
      where: { id: booking.id },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        addons: {
          include: { addon: true },
        },
      },
    });

    const finalBooking = bookingWithAddons || booking;
    await this.sendBookingCreatedEmails(finalBooking, settings);
    return this.enrichBookingResponse(finalBooking);
  }

  // --- Reschedule Booking ---
  async rescheduleBooking(
    bookingId: string,
    dto: RescheduleBookingDto,
    userId?: string,
    adminUser?: any,
  ) {
    let booking;
    if (adminUser) {
      const admin = await this.prisma.admin.findUnique({
        where: { id: adminUser.id },
      });
      booking = await this.prisma.booking.findFirst({
        where: { id: bookingId, branch: { businessId: admin.businessId } },
        include: { service: { include: { resourceRequirements: true } } },
      });
    } else {
      booking = await this.prisma.booking.findFirst({
        where: { id: bookingId, userId },
        include: { service: { include: { resourceRequirements: true } } },
      });
    }

    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status === 'CANCELLED' || booking.status === 'COMPLETED') {
      throw new BadRequestException(
        'Cannot reschedule a cancelled or completed booking',
      );
    }

    // Enforce reschedule policy for customer-initiated reschedules (not admin)
    if (userId && !adminUser) {
      const settings = await this.getBusinessSettings(booking.branchId);
      const reschedulePolicy = settings?.bookingPolicies?.reschedulePolicy;

      if (reschedulePolicy) {
        if (reschedulePolicy.enabled === false) {
          throw new BadRequestException(
            'Online rescheduling is not allowed. Please contact the business directly.',
          );
        }

        const deadlineHours = reschedulePolicy.hoursBeforeAppointment;
        if (deadlineHours && deadlineHours > 0) {
          const now = new Date();
          const bookingStart = new Date(booking.startTime);
          const hoursUntilBooking =
            (bookingStart.getTime() - now.getTime()) / (1000 * 60 * 60);

          if (hoursUntilBooking < deadlineHours) {
            throw new BadRequestException(
              `Rescheduling must be done at least ${deadlineHours} hour(s) before the appointment`,
            );
          }
        }
      }
    }

    const newStart = new Date(dto.startTime);
    const newEnd = new Date(
      newStart.getTime() + booking.service.duration * 60000,
    );
    const { staffId: preferredStaffId, roomId: preferredRoomId } =
      this.extractAssignmentPreference(dto);
    const targetResourceId =
      preferredStaffId || preferredRoomId || booking.resourceId || booking.assetId;
    const targetDate = newStart.toISOString().split('T')[0];
    const availability = await this.getAvailability({
      serviceId: booking.serviceId,
      branchId: booking.branchId,
      date: targetDate,
      resourceId: targetResourceId || undefined,
    });
    const matchingStaticSlot = availability.find(
      (slot) =>
        !!slot.sessionId &&
        new Date(slot.startTime).getTime() === newStart.getTime() &&
        (!targetResourceId || slot.resourceId === targetResourceId),
    );

    if (matchingStaticSlot?.sessionId) {
      const settings = await this.getBusinessSettings(booking.branchId);
      const staticPayload = await this.resolveStaticBookingPayload(
        matchingStaticSlot.sessionId,
        booking.serviceId,
        booking.branchId,
        newStart,
        settings,
        preferredRoomId,
        bookingId,
      );

      const updated = await this.prisma.booking.update({
        where: { id: bookingId },
        data: {
          serviceId: staticPayload.finalServiceId,
          startTime: staticPayload.sessionStartTime,
          endTime: staticPayload.sessionEndTime,
          resourceId: staticPayload.sessionResourceId,
          assetId: staticPayload.assignedAssetId,
          sessionId: staticPayload.session.id,
        },
        include: {
          service: true,
          branch: true,
          resource: true,
          asset: true,
          session: true,
          addons: {
            include: { addon: true },
          },
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              mobile: true,
            },
          },
        },
      });

      return this.enrichBookingResponse(updated);
    }

    if (targetResourceId) {
      const targetResource = await this.prisma.resource.findUnique({
        where: { id: targetResourceId },
        select: {
          id: true,
          bookingMode: true,
          pendingBookingMode: true,
          bookingModeEffectiveDate: true,
        },
      });

      if (
        targetResource &&
        this.getEffectiveBookingModeAtDate(targetResource as any, newStart) ===
          'STATIC'
      ) {
        throw new BadRequestException(
          'No available session for the requested time slot',
        );
      }
    }

    const bookingModel = await this.getServiceBookingModel(
      booking.serviceId,
      booking.branchId,
    );
    let newResourceId: string | null = null;
    let newAssetId: string | null = booking.assetId;

    if (bookingModel === 'STAFF') {
      if (preferredStaffId) {
        await this.ensureDynamicResource(preferredStaffId, newStart);
      }
      newResourceId = await this.resolveBookableStaffSlot(
        booking.serviceId,
        booking.branchId,
        newStart,
        preferredStaffId,
      );

      const requirements = (booking.service as any).resourceRequirements || [];
      newAssetId = await this.resolveAssetAssignment({
        branchId: booking.branchId,
        staffId: newResourceId,
        preferredRoomId,
        startTime: newStart,
        endTime: newEnd,
        requirements,
      });
    } else {
      if (preferredStaffId) {
        throw new BadRequestException(
          'This service is asset-based and does not require staff selection',
        );
      }
      newAssetId = await this.resolveAssetOnlySlot(
        booking.serviceId,
        booking.branchId,
        newStart,
        booking.service.duration,
        preferredRoomId,
      );
    }

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        startTime: newStart,
        endTime: newEnd,
        resourceId: newResourceId,
        assetId: newAssetId,
        sessionId: null,
      },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        addons: {
          include: { addon: true },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
      },
    });

    return this.enrichBookingResponse(updated);
  }

  // --- User Bookings (with optional status filter) ---
  async getUserBookings(userId: string, filters?: { status?: string }) {
    const where: any = { userId };
    if (filters?.status) {
      const statuses = filters.status.split(',').map((s) => s.trim());
      if (statuses.length > 0) {
        where.status = { in: statuses as BookingStatus[] };
      }
    }
    const bookings = await this.prisma.booking.findMany({
      where,
      include: {
        service: true,
        branch: { include: { business: { include: { settings: true } } } },
        resource: true,
        asset: true,
      },
      orderBy: { startTime: 'desc' },
    });

    return bookings.map((booking) => {
      const { branch, ...rest } = booking;
      const settings = (branch as any)?.business?.settings;
      const bookingPolicies = (settings?.bookingPolicies as any) ?? {};

      const cancellationPolicy = bookingPolicies.cancellationPolicy ?? {};
      const reschedulePolicy = bookingPolicies.reschedulePolicy ?? {};

      const now = new Date();
      const startTime = new Date(booking.startTime);
      const hoursUntil =
        (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
      const isUpcoming =
        booking.status !== 'CANCELLED' &&
        booking.status !== 'COMPLETED' &&
        booking.status !== 'NO_SHOW' &&
        startTime > now;

      // canCancel: appointment must be upcoming, policy must be enabled,
      // and we must still be outside the cancellation deadline
      let canCancel = false;
      let cancellationDisabled = false; // business has turned off online cancellations
      let cancelCutoffTime: string | null = null; // ISO datetime — the last moment to cancel
      let cancelDeadlineHours: number | null = null;
      if (isUpcoming) {
        if (cancellationPolicy.enabled === false) {
          canCancel = false;
          cancellationDisabled = true;
        } else {
          const deadlineHours = cancellationPolicy.hoursBeforeAppointment ?? 0;
          cancelDeadlineHours = deadlineHours;
          canCancel = hoursUntil >= deadlineHours;
          if (deadlineHours > 0) {
            // cutoff = appointment start − deadline hours
            cancelCutoffTime = new Date(
              startTime.getTime() - deadlineHours * 60 * 60 * 1000,
            ).toISOString();
          }
        }
      }

      // canReschedule: same logic with reschedule policy
      let canReschedule = false;
      let rescheduleCutoffTime: string | null = null;
      let rescheduleDeadlineHours: number | null = null;
      if (isUpcoming) {
        if (reschedulePolicy.enabled === false) {
          canReschedule = false;
        } else {
          const deadlineHours = reschedulePolicy.hoursBeforeAppointment ?? 0;
          rescheduleDeadlineHours = deadlineHours;
          canReschedule = hoursUntil >= deadlineHours;
          if (deadlineHours > 0) {
            rescheduleCutoffTime = new Date(
              startTime.getTime() - deadlineHours * 60 * 60 * 1000,
            ).toISOString();
          }
        }
      }

      return {
        ...rest,
        branch: {
          id: branch?.id,
          name: branch?.name,
          address: branch?.address,
          mobile: branch?.mobile,
        },
        canCancel,
        canReschedule,
        cancellationDisabled,
        ...(cancelDeadlineHours !== null && { cancelDeadlineHours }),
        ...(cancelCutoffTime !== null && { cancelCutoffTime }),
        ...(rescheduleDeadlineHours !== null && { rescheduleDeadlineHours }),
        ...(rescheduleCutoffTime !== null && { rescheduleCutoffTime }),
      };
    });
  }

  async cancelBooking(bookingId: string, userId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId },
      select: {
        id: true,
        status: true,
        branchId: true,
        startTime: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    if (booking.status === 'CANCELLED') {
      throw new BadRequestException('Booking is already cancelled');
    }

    // Enforce cancellation policy
    const settings = await this.getBusinessSettings(booking.branchId);
    const cancellationPolicy =
      settings?.bookingPolicies?.cancellationPolicy;

    if (cancellationPolicy) {
      // Check if cancellations are allowed
      if (cancellationPolicy.enabled === false) {
        throw new BadRequestException(
          'Online cancellations are not allowed for this business. Please contact the business directly.',
        );
      }

      // Check cancellation deadline
      const deadlineHours = cancellationPolicy.hoursBeforeAppointment;
      if (deadlineHours && deadlineHours > 0) {
        const now = new Date();
        const bookingStart = new Date(booking.startTime);
        const hoursUntilBooking =
          (bookingStart.getTime() - now.getTime()) / (1000 * 60 * 60);

        if (hoursUntilBooking < deadlineHours) {
          throw new BadRequestException(
            `Cancellations must be made at least ${deadlineHours} hour(s) before the appointment`,
          );
        }
      }
    }

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
      include: {
        service: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        branch: true,
      },
    });

    await this.dispatchCancellationPushIfNeeded(booking.status, updated);
    return updated;
  }

  async getBusinessBookings(
    currentUser: any,
    filters?: {
      date?: string;
      fromDate?: string;
      toDate?: string;
      staffId?: string;
      branchId?: string;
      status?: string;
      search?: string;
      page?: number;
      pageSize?: number;
      sortBy?: string;
      sortOrder?: string;
    },
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const where: any = {
      branch: { businessId: admin.businessId },
    };

    if (filters?.branchId) {
      where.branchId = filters.branchId;
    }

    const normalizedStaffFilter = this.normalizeSelectionValue(filters?.staffId);
    if (normalizedStaffFilter) {
      where.resourceId = normalizedStaffFilter;
    }

    if (filters?.status) {
      const statuses = filters.status
        .split(',')
        .map((status) => this.normalizeBookingStatusInput(status))
        .filter(Boolean);
      if (statuses.length === 1) {
        where.status = statuses[0];
      } else if (statuses.length > 1) {
        where.status = { in: statuses };
      }
    }

    // Date range takes priority over single date
    if (filters?.fromDate && filters?.toDate) {
      const from = new Date(filters.fromDate);
      from.setHours(0, 0, 0, 0);
      const to = new Date(filters.toDate);
      to.setHours(23, 59, 59, 999);
      where.startTime = { gte: from, lte: to };
    } else if (filters?.date) {
      const startOfDay = new Date(filters.date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(filters.date);
      endOfDay.setHours(23, 59, 59, 999);
      where.startTime = { gte: startOfDay, lte: endOfDay };
    }

    // Pagination
    const page = filters?.page && filters.page > 0 ? filters.page : 1;
    const pageSize =
      filters?.pageSize && filters.pageSize > 0
        ? Math.min(filters.pageSize, 1000)
        : 50;

    const allowedSortFields = ['startTime', 'createdAt', 'updatedAt', 'status'];
    const sortBy = allowedSortFields.includes(filters?.sortBy || '')
      ? (filters.sortBy as string)
      : 'startTime';
    const sortOrder =
      (filters?.sortOrder || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';

    const search = (filters?.search || '').trim();
    if (search) {
      const idTerm = search.toLowerCase().startsWith('bk-')
        ? search.slice(3)
        : search;

      where.OR = [
        { id: { contains: idTerm, mode: 'insensitive' } },
        { customerName: { contains: search, mode: 'insensitive' } },
        { customerPhone: { contains: search, mode: 'insensitive' } },
        { customerEmail: { contains: search, mode: 'insensitive' } },
        { resource: { name: { contains: search, mode: 'insensitive' } } },
        { service: { name: { contains: search, mode: 'insensitive' } } },
        { user: { firstName: { contains: search, mode: 'insensitive' } } },
        { user: { lastName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        include: {
          service: true,
          branch: true,
          resource: true,
          asset: true,
          session: true,
          addons: {
            include: { addon: true },
          },
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              mobile: true,
            },
          },
        },
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);

    const mapped = data.map((booking) =>
      this.enrichBookingResponse(booking, search || undefined),
    );

    return {
      data: mapped,
      total,
      page,
      pageSize,
      hasNext: page * pageSize < total,
      sortBy,
      sortOrder,
    };
  }

  async updateBookingStatus(
    bookingId: string,
    status: string,
    currentUser: any,
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        branch: { businessId: admin.businessId },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    const normalizedStatus = this.normalizeBookingStatusInput(status);
    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: normalizedStatus as any },
      include: {
        service: true,
        resource: true,
        asset: true,
        session: true,
        addons: {
          include: { addon: true },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        branch: true,
      },
    });

    await this.dispatchCancellationPushIfNeeded(booking.status, updated);
    return this.enrichBookingResponse(updated);
  }

  // --- Admin Update Booking Details ---
  async updateBooking(
    bookingId: string,
    dto: UpdateBookingDto,
    currentUser: any,
  ) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        branch: { businessId: admin.businessId },
      },
      include: {
        service: true,
        resource: true,
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        branch: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    const normalizedStatus = this.normalizeBookingStatusInput(dto.status);
    const normalizedPaymentStatus = this.normalizePaymentStatusInput(
      dto.paymentStatus,
    );
    const requestedNeedConfirm =
      (dto.paymentStatus || '').toLowerCase().includes('need_confirm') ||
      (dto.paymentStatus || '').toLowerCase().includes('need-confirm');
    const paymentMethod = this.normalizePaymentMethodInput(dto.paymentMethod);
    const paymentReference = dto.instapayReference || dto.paymentReference;
    const inferredStatus = this.inferStatusFromPayment(
      paymentMethod,
      normalizedPaymentStatus,
    );

    const updateData: any = {
      isStarred: dto.isStarred,
      businessNotes: dto.businessNotes,
      notes: dto.notes,
    };

    if (normalizedStatus) {
      updateData.status = normalizedStatus;
    } else if (requestedNeedConfirm) {
      updateData.status = BookingStatus.NEEDS_CONFIRMATION;
    } else if (inferredStatus) {
      updateData.status = inferredStatus;
    }
    if (normalizedPaymentStatus) {
      updateData.paymentStatus = normalizedPaymentStatus;
    }
    if (paymentReference !== undefined) {
      updateData.paymentReference = paymentReference;
    }
    if (paymentMethod !== undefined) {
      updateData.paymentMethod = paymentMethod;
    }
    if (dto.partySize !== undefined) {
      updateData.partySize = dto.partySize;
    }

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: updateData,
      include: {
        service: true,
        resource: true,
        asset: true,
        session: true,
        addons: {
          include: { addon: true },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        branch: true,
      },
    });

    await this.dispatchCancellationPushIfNeeded(booking.status, updated);
    return this.enrichBookingResponse(updated);
  }

  // --- Get Single Booking Details (Admin) ---
  async getBookingDetails(bookingId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        branch: { businessId: admin.businessId },
      },
      include: {
        service: true,
        resource: true,
        asset: true,
        session: true,
        addons: {
          include: { addon: true },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
        branch: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return this.enrichBookingResponse(booking);
  }

  // --- Admin Delete Booking ---
  async deleteBooking(bookingId: string, currentUser: any) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
    });

    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        branch: { businessId: admin.businessId },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    await this.prisma.booking.delete({
      where: { id: bookingId },
    });

    return { message: 'Booking deleted successfully' };
  }

  // --- Admin Booking Creation ---
  async createAdminBooking(dto: CreateAdminBookingDto) {
    const {
      serviceId,
      branchId,
      startTime,
      notes,
      customerName,
      customerEmail,
      customerPhone,
      userId,
    } = dto;
    await this.ensureBranchActive(branchId);
    const sessionId = (dto as any).sessionId;
    const { staffId: preferredStaffId, roomId: preferredRoomId } =
      this.extractAssignmentPreference(dto);

    const service = await this.prisma.service.findUnique({
      where: { id: serviceId },
      include: { resourceRequirements: true },
    });
    if (!service) throw new NotFoundException('Service not found');
    const settings = await this.getBusinessSettings(branchId);

    const startDateTime = new Date(startTime);

    if (sessionId) {
      const created = await this.createStaticModeBooking(
        sessionId,
        serviceId,
        branchId,
        startDateTime,
        notes,
        userId || null,
        customerName,
        customerEmail,
        customerPhone,
        settings,
        preferredRoomId,
        dto.partySize,
        dto.addons,
      );

      if (
        dto.status !== undefined ||
        dto.paymentStatus !== undefined ||
        dto.paymentMethod !== undefined ||
        dto.paymentReference !== undefined ||
        dto.instapayReference !== undefined
      ) {
        const normalizedPaymentStatus = this.normalizePaymentStatusInput(
          dto.paymentStatus,
        );
        const requestedNeedConfirm =
          (dto.paymentStatus || '').toLowerCase().includes('need_confirm') ||
          (dto.paymentStatus || '').toLowerCase().includes('need-confirm');
        const paymentMethod = this.normalizePaymentMethodInput(dto.paymentMethod);
        const paymentReference = dto.instapayReference || dto.paymentReference;
        const normalizedStatus = this.normalizeBookingStatusInput(dto.status);
        const inferredStatus = this.inferStatusFromPayment(
          paymentMethod,
          normalizedPaymentStatus,
        );
        const finalStatus =
          normalizedStatus ||
          (requestedNeedConfirm ? BookingStatus.NEEDS_CONFIRMATION : undefined) ||
          inferredStatus ||
          created.status;

        const updated = await this.prisma.booking.update({
          where: { id: created.id },
          data: {
            status: finalStatus as any,
            paymentStatus: normalizedPaymentStatus as any,
            paymentMethod,
            paymentReference,
          },
          include: {
            service: true,
            branch: true,
            resource: true,
            asset: true,
            session: true,
            addons: {
              include: { addon: true },
            },
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                mobile: true,
              },
            },
          },
        });
        await this.sendBookingCreatedEmails(updated, settings);
        return this.enrichBookingResponse(updated);
      }

      await this.sendBookingCreatedEmails(created, settings);
      return created;
    }

    const bookingModel = await this.getServiceBookingModel(serviceId, branchId);
    let assignedResourceId: string | null = null;
    let assignedAssetId: string | null = null;
    const endDateTime = new Date(
      startDateTime.getTime() + service.duration * 60000,
    );

    if (bookingModel === 'STAFF') {
      if (preferredStaffId) {
        await this.ensureDynamicResource(preferredStaffId, startDateTime);
      }

      assignedResourceId = await this.resolveBookableStaffSlot(
        serviceId,
        branchId,
        startDateTime,
        preferredStaffId,
      );

      const requirements = (service as any).resourceRequirements || [];
      assignedAssetId = await this.resolveAssetAssignment({
        branchId,
        staffId: assignedResourceId,
        preferredRoomId,
        startTime: startDateTime,
        endTime: endDateTime,
        requirements,
      });
    } else {
      if (preferredStaffId) {
        throw new BadRequestException(
          'This service is asset-based and does not require staff selection',
        );
      }
      assignedAssetId = await this.resolveAssetOnlySlot(
        serviceId,
        branchId,
        startDateTime,
        service.duration,
        preferredRoomId,
      );
    }

    const normalizedPaymentStatus = this.normalizePaymentStatusInput(
      dto.paymentStatus,
    );
    const requestedNeedConfirm =
      (dto.paymentStatus || '').toLowerCase().includes('need_confirm') ||
      (dto.paymentStatus || '').toLowerCase().includes('need-confirm');
    const paymentMethod = this.normalizePaymentMethodInput(dto.paymentMethod);
    const paymentReference = dto.instapayReference || dto.paymentReference;
    const normalizedStatus = this.normalizeBookingStatusInput(dto.status);
    const inferredStatus = this.inferStatusFromPayment(
      paymentMethod,
      normalizedPaymentStatus,
    );
    const finalStatus =
      normalizedStatus ||
      (requestedNeedConfirm ? BookingStatus.NEEDS_CONFIRMATION : undefined) ||
      inferredStatus ||
      BookingStatus.CONFIRMED;

    const created = await this.prisma.booking.create({
      data: {
        userId: userId || undefined,
        serviceId,
        branchId,
        resourceId: assignedResourceId,
        assetId: assignedAssetId,
        startTime: startDateTime,
        endTime: endDateTime,
        notes,
        status: finalStatus,
        paymentStatus: normalizedPaymentStatus,
        paymentMethod,
        paymentReference,
        customerName,
        customerEmail,
        customerPhone,
        bookedBy: 'admin',
        partySize: dto.partySize || 1,
      },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        addons: {
          include: { addon: true },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
      },
    });

    await this.applyBookingAddons(created.id, serviceId, dto.addons);
    const createdWithAddons = await this.prisma.booking.findUnique({
      where: { id: created.id },
      include: {
        service: true,
        branch: true,
        resource: true,
        asset: true,
        session: true,
        addons: {
          include: { addon: true },
        },
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            mobile: true,
          },
        },
      },
    });

    const finalBooking = createdWithAddons || created;
    await this.sendBookingCreatedEmails(finalBooking, settings);
    return this.enrichBookingResponse(finalBooking);
  }
}
