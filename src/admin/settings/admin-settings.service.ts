import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class AdminSettingsService {
  constructor(private prisma: PrismaService) {}

  private readonly defaultWeekendDays = ['friday', 'saturday'];

  private async getBusinessIdFromAdmin(currentUser: any): Promise<string> {
    const admin = await this.prisma.admin.findUnique({
      where: { id: currentUser.id },
      select: { businessId: true },
    });

    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    return admin.businessId;
  }

  private toNumber(value: any, fallback: number): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private clampNumber(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  private mergeSection(base: any, patch: any) {
    return {
      ...(base || {}),
      ...(patch || {}),
    };
  }

  private normalizeSchedulingSettings(value: any) {
    const current = value || {};
    const overbookingType =
      String(current.overbookingType || 'percentage').toLowerCase() === 'fixed'
        ? 'fixed'
        : 'percentage';

    return {
      ...current,
      allowOverbooking: current.allowOverbooking === true,
      overbookingPercentage: Math.max(
        0,
        this.toNumber(current.overbookingPercentage, 0),
      ),
      overbookingType,
      overbookingFixedCount: Math.max(
        0,
        Math.floor(this.toNumber(current.overbookingFixedCount, 0)),
      ),
      enableWaitlist: current.enableWaitlist === true,
      bufferTimeBetweenBookings: Math.max(
        0,
        Math.floor(this.toNumber(current.bufferTimeBetweenBookings, 0)),
      ),
    };
  }

  private normalizeBookingPolicies(value: any) {
    const current = value || {};
    const noShowPolicy = { ...(current.noShowPolicy || {}) };

    const restrictAfterCount = Math.floor(
      this.toNumber(noShowPolicy.restrictAfterCount, 3),
    );
    if (restrictAfterCount < 1) {
      throw new BadRequestException(
        'noShowPolicy.restrictAfterCount must be at least 1',
      );
    }

    noShowPolicy.restrictAfterCount = restrictAfterCount;
    noShowPolicy.restrictFutureBookings =
      noShowPolicy.restrictFutureBookings === true;

    return {
      ...current,
      noShowPolicy,
    };
  }

  private normalizeNotificationChannels(value: any) {
    return {
      email: value?.email === true,
      sms: value?.sms === true,
      push: value?.push === true,
    };
  }

  private normalizeNotificationSettings(value: any) {
    const current = value || {};
    const beforeHours = Array.isArray(current.customerReminders?.beforeHours)
      ? current.customerReminders.beforeHours
          .map((hour: any) => Number(hour))
          .filter((hour: any) => Number.isFinite(hour) && hour >= 0)
      : [];

    const recipients = Array.isArray(current.dailyDigest?.recipients)
      ? current.dailyDigest.recipients.filter(
          (recipient: any) =>
            typeof recipient === 'string' && recipient.trim().length > 0,
        )
      : [];

    return {
      ...current,
      newBookingAlert: this.normalizeNotificationChannels(current.newBookingAlert),
      cancellationAlert: this.normalizeNotificationChannels(
        current.cancellationAlert,
      ),
      customerReminders: {
        enabled: current.customerReminders?.enabled === true,
        beforeHours,
      },
      staffNotifications: current.staffNotifications === true,
      dailyDigest: {
        enabled: current.dailyDigest?.enabled === true,
        time:
          typeof current.dailyDigest?.time === 'string' &&
          current.dailyDigest.time.trim().length > 0
            ? current.dailyDigest.time
            : '09:00',
        recipients,
      },
    };
  }

  private normalizePaymentSettings(value: any) {
    const current = value || {};
    const requireDeposit =
      current.requireDeposit ?? current.depositRequired ?? false;

    const acceptedPaymentMethodsRaw =
      current.acceptedPaymentMethods ?? current.acceptedMethods ?? [];
    const acceptedPaymentMethods = Array.isArray(acceptedPaymentMethodsRaw)
      ? acceptedPaymentMethodsRaw.filter(
          (method: any) => typeof method === 'string' && method.trim().length > 0,
        )
      : [];

    const depositPercentage = this.clampNumber(
      this.toNumber(current.depositPercentage, 0),
      0,
      100,
    );
    const taxRate = this.clampNumber(
      this.toNumber(current.taxRate ?? current.taxPercentage, 0),
      0,
      100,
    );
    const taxInclusive = current.taxInclusive === true;

    return {
      ...current,
      requireDeposit: requireDeposit === true,
      depositRequired: requireDeposit === true,
      depositPercentage,
      acceptedPaymentMethods,
      acceptedMethods: acceptedPaymentMethods,
      taxRate,
      taxPercentage: taxRate,
      taxInclusive,
      taxEnabled:
        current.taxEnabled === undefined ? taxRate > 0 : current.taxEnabled === true,
    };
  }

  private normalizeCalendarSettings(value: any) {
    const current = value || {};
    const weekendDaysRaw = Array.isArray(current.weekendDays)
      ? current.weekendDays
      : this.defaultWeekendDays;

    const weekendDays = weekendDaysRaw
      .map((day: any) => String(day).toLowerCase().trim())
      .filter((day: string) =>
        [
          'sunday',
          'monday',
          'tuesday',
          'wednesday',
          'thursday',
          'friday',
          'saturday',
        ].includes(day),
      );

    return {
      ...current,
      weekendDays: weekendDays.length > 0 ? weekendDays : this.defaultWeekendDays,
    };
  }

  private normalizeSettingsPayload(settings: any, businessId: string) {
    const current = settings || {};
    return {
      ...current,
      businessId: current.businessId || businessId,
      bookingPolicies: this.normalizeBookingPolicies(current.bookingPolicies || {}),
      paymentSettings: this.normalizePaymentSettings(current.paymentSettings || {}),
      notificationSettings: this.normalizeNotificationSettings(
        current.notificationSettings || {},
      ),
      schedulingSettings: this.normalizeSchedulingSettings(
        current.schedulingSettings || {},
      ),
      customerSettings: current.customerSettings || {},
      calendarSettings: this.normalizeCalendarSettings(
        current.calendarSettings || {},
      ),
      brandingSettings: current.brandingSettings || {},
    };
  }

  private async getRawSettings(businessId: string) {
    return this.prisma.businessSettings.findUnique({
      where: { businessId },
    });
  }

  private async upsertNormalizedSettings(
    businessId: string,
    data: Record<string, any>,
  ) {
    const saved = await this.prisma.businessSettings.upsert({
      where: { businessId },
      create: {
        businessId,
        ...data,
      },
      update: data,
    });

    return this.normalizeSettingsPayload(saved, businessId);
  }

  async getSettings(currentUser: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const settings = await this.getRawSettings(businessId);
    return this.normalizeSettingsPayload(settings, businessId);
  }

  async upsertSettings(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);
    const payload: any = { ...(data || {}) };

    if (payload.schedulingSettings !== undefined) {
      payload.schedulingSettings = this.normalizeSchedulingSettings(
        this.mergeSection(existing?.schedulingSettings, payload.schedulingSettings),
      );
    }

    if (payload.bookingPolicies !== undefined) {
      const mergedBookingPolicies = this.mergeSection(
        existing?.bookingPolicies,
        payload.bookingPolicies,
      );
      mergedBookingPolicies.noShowPolicy = this.mergeSection(
        (existing?.bookingPolicies as any)?.noShowPolicy,
        payload.bookingPolicies?.noShowPolicy,
      );
      payload.bookingPolicies = this.normalizeBookingPolicies(mergedBookingPolicies);
    }

    if (payload.notificationSettings !== undefined) {
      const mergedNotifications = this.mergeSection(
        existing?.notificationSettings,
        payload.notificationSettings,
      );
      mergedNotifications.newBookingAlert = this.mergeSection(
        (existing?.notificationSettings as any)?.newBookingAlert,
        payload.notificationSettings?.newBookingAlert,
      );
      mergedNotifications.cancellationAlert = this.mergeSection(
        (existing?.notificationSettings as any)?.cancellationAlert,
        payload.notificationSettings?.cancellationAlert,
      );
      mergedNotifications.customerReminders = this.mergeSection(
        (existing?.notificationSettings as any)?.customerReminders,
        payload.notificationSettings?.customerReminders,
      );
      mergedNotifications.dailyDigest = this.mergeSection(
        (existing?.notificationSettings as any)?.dailyDigest,
        payload.notificationSettings?.dailyDigest,
      );
      payload.notificationSettings =
        this.normalizeNotificationSettings(mergedNotifications);
    }

    if (payload.paymentSettings !== undefined) {
      payload.paymentSettings = this.normalizePaymentSettings(
        this.mergeSection(existing?.paymentSettings, payload.paymentSettings),
      );
    }

    if (payload.calendarSettings !== undefined) {
      payload.calendarSettings = this.normalizeCalendarSettings(
        this.mergeSection(existing?.calendarSettings, payload.calendarSettings),
      );
    }

    return this.upsertNormalizedSettings(businessId, payload);
  }

  async updateSchedulingSettings(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);

    const schedulingSettings = this.normalizeSchedulingSettings(
      this.mergeSection(existing?.schedulingSettings, data),
    );

    return this.upsertNormalizedSettings(businessId, { schedulingSettings });
  }

  async updateBookingPolicies(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);

    const merged = this.mergeSection(existing?.bookingPolicies, data);
    merged.noShowPolicy = this.mergeSection(
      (existing?.bookingPolicies as any)?.noShowPolicy,
      data?.noShowPolicy,
    );
    const bookingPolicies = this.normalizeBookingPolicies(merged);

    return this.upsertNormalizedSettings(businessId, { bookingPolicies });
  }

  async updateNotificationSettings(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);

    const merged = this.mergeSection(existing?.notificationSettings, data);
    merged.newBookingAlert = this.mergeSection(
      (existing?.notificationSettings as any)?.newBookingAlert,
      data?.newBookingAlert,
    );
    merged.cancellationAlert = this.mergeSection(
      (existing?.notificationSettings as any)?.cancellationAlert,
      data?.cancellationAlert,
    );
    merged.customerReminders = this.mergeSection(
      (existing?.notificationSettings as any)?.customerReminders,
      data?.customerReminders,
    );
    merged.dailyDigest = this.mergeSection(
      (existing?.notificationSettings as any)?.dailyDigest,
      data?.dailyDigest,
    );

    const notificationSettings = this.normalizeNotificationSettings(merged);

    return this.upsertNormalizedSettings(businessId, { notificationSettings });
  }

  async updatePaymentSettings(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);

    const paymentSettings = this.normalizePaymentSettings(
      this.mergeSection(existing?.paymentSettings, data),
    );

    return this.upsertNormalizedSettings(businessId, { paymentSettings });
  }

  async updateCalendarSettings(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);

    const calendarSettings = this.normalizeCalendarSettings(
      this.mergeSection(existing?.calendarSettings, data),
    );

    return this.upsertNormalizedSettings(businessId, { calendarSettings });
  }

  async updateBrandingSettings(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);

    const brandingSettings = this.mergeSection(existing?.brandingSettings, data);

    return this.upsertNormalizedSettings(businessId, { brandingSettings });
  }

  async updateCustomerSettings(currentUser: any, data: any) {
    const businessId = await this.getBusinessIdFromAdmin(currentUser);
    const existing = await this.getRawSettings(businessId);

    const customerSettings = this.mergeSection(existing?.customerSettings, data);

    return this.upsertNormalizedSettings(businessId, { customerSettings });
  }
}
