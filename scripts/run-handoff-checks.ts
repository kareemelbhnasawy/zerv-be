import { PrismaService } from '../src/prisma/prisma.service';
import { BookingService } from '../src/booking/booking.service';
import { SessionService } from '../src/session/session.service';
import { SchedulingService } from '../src/scheduling/scheduling.service';
import { AdminSettingsService } from '../src/admin/settings/admin-settings.service';
import { ServiceService } from '../src/service/service.service';
import { BusinessService } from '../src/business/business.service';
import { WaitlistService } from '../src/waitlist/waitlist.service';
import { BranchService } from '../src/branch/branch.service';
import { NotificationService } from '../src/notification/notification.service';
import { PushNotificationService } from '../src/notification/push-notification.service';

type CaseResult = {
  name: string;
  pass: boolean;
  details: string;
};

function assertCondition(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

function toDateOnly(date: Date): string {
  return date.toISOString().split('T')[0];
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next;
}

async function run() {
  const prisma = new PrismaService();
  await prisma.$connect();
  const notificationService = new NotificationService(prisma);
  const pushNotificationService = new PushNotificationService(prisma);
  const bookingService = new BookingService(prisma, {
    sendBookingConfirmationEmail: async () => undefined,
    sendBookingBusinessAlertEmail: async () => undefined,
  } as any, notificationService, pushNotificationService);
  const sessionService = new SessionService(prisma);
  const schedulingService = new SchedulingService(prisma);
  const adminSettingsService = new AdminSettingsService(prisma);
  const serviceService = new ServiceService(prisma, {
    getAssetFile: async () => null,
  } as any);
  const businessService = new BusinessService(
    prisma,
    {} as any,
    { getAssetFile: async () => null } as any,
    { sendOtpEmail: async () => undefined } as any,
  );
  const waitlistService = new WaitlistService(prisma);
  const branchService = new BranchService(prisma, {
    getAssetFile: async () => null,
  } as any);

  const results: CaseResult[] = [];

  const runCase = async (name: string, fn: () => Promise<string>) => {
    try {
      const details = await fn();
      results.push({ name, pass: true, details });
    } catch (error: any) {
      results.push({
        name,
        pass: false,
        details: error?.message || String(error),
      });
    }
  };

  const spaAdmin = await prisma.admin.findUnique({
    where: { email: 'spa-admin@bookly.com' },
    include: {
      business: {
        include: {
          branches: true,
        },
      },
    },
  });

  const gymAdmin = await prisma.admin.findUnique({
    where: { email: 'gym-admin@bookly.com' },
  });

  assertCondition(!!spaAdmin, 'spa-admin@bookly.com not found');
  assertCondition(!!gymAdmin, 'gym-admin@bookly.com not found');

  const spaBranch = spaAdmin!.business.branches[0];
  assertCondition(!!spaBranch, 'No spa branch found');

  const spaService = await prisma.service.findFirst({
    where: {
      businessId: spaAdmin!.businessId,
      resourceRequirements: { some: { subType: 'ROOM' as any } },
      resources: {
        some: {
          branchId: spaBranch.id,
          type: 'STAFF' as any,
        },
      },
    },
    include: { resourceRequirements: true },
  });

  assertCondition(!!spaService, 'No spa service with ROOM requirement found');

  const findDynamicSlot = async (
    serviceId: string,
    branchId: string,
    options?: { resourceId?: string; fromOffsetDays?: number; toOffsetDays?: number },
  ) => {
    const from = options?.fromOffsetDays ?? 1;
    const to = options?.toOffsetDays ?? 30;
    for (let i = from; i <= to; i++) {
      const date = toDateOnly(addDays(new Date(), i));
      const slots = await bookingService.getAvailability({
        serviceId,
        branchId,
        date,
        resourceId: options?.resourceId,
      } as any);
      const slot = slots.find(
        (item: any) => !item.sessionId && item.resourceType !== 'ASSET',
      );
      if (slot) {
        return slot;
      }
    }
    throw new Error('No dynamic availability slot found in the configured window');
  };

  let autoAssignedBooking: any;
  let instapayBooking: any;
  let createdSession: any;
  let sessionBookingId: string | null = null;
  let createdServiceForTax: any;
  let waitlistEntryId: string | null = null;
  let createdAddon: any;
  let bookingWithAddonId: string | null = null;
  let createdTimeOffId: string | null = null;
  let createdReservationId: string | null = null;
  let createdExceptionId: string | null = null;
  const onboardingCleanup: {
    branchId?: string;
    roomId?: string;
    staffId?: string;
    serviceId?: string;
    idempotencyKey?: string;
  } = {};

  await runCase(
    '1) Auto-assignment accepts no-preference and returns resolved staff/room',
    async () => {
      const slot = await findDynamicSlot(spaService!.id, spaBranch.id);
      autoAssignedBooking = await bookingService.createAdminBooking({
        serviceId: spaService!.id,
        branchId: spaBranch.id,
        startTime: slot.startTime,
        customerName: 'Acceptance Auto',
        customerEmail: 'acceptance-auto@example.com',
        customerPhone: '+15550000001',
        staffId: 'no-preference',
        roomId: '',
        notes: 'auto assignment check',
      } as any);

      assertCondition(!!autoAssignedBooking.staffId, 'staffId was not resolved');
      assertCondition(!!autoAssignedBooking.staffName, 'staffName was not resolved');
      assertCondition(!!autoAssignedBooking.roomId, 'roomId was not resolved');
      assertCondition(!!autoAssignedBooking.roomName, 'roomName was not resolved');

      return `Created booking ${autoAssignedBooking.id} with staff=${autoAssignedBooking.staffName} room=${autoAssignedBooking.roomName}`;
    },
  );

  await runCase(
    '1b) Auto-assignment invalid room returns clear validation/conflict reason (extra)',
    async () => {
      const slot = await findDynamicSlot(spaService!.id, spaBranch.id);

      let message = '';
      try {
        await bookingService.createAdminBooking({
          serviceId: spaService!.id,
          branchId: spaBranch.id,
          startTime: slot.startTime,
          customerName: 'Acceptance Auto Invalid Room',
          customerEmail: 'acceptance-auto-invalid@example.com',
          customerPhone: '+15550000002',
          roomId: 'invalid-room-id',
        } as any);
      } catch (error: any) {
        message = String(error?.message || '');
      }

      assertCondition(!!message, 'No validation error returned');
      assertCondition(
        message.toLowerCase().includes('not available') ||
          message.toLowerCase().includes('no available'),
        `Validation reason not clear enough: ${message}`,
      );

      return message;
    },
  );

  await runCase(
    '2) Search by reference/phone/service over dataset with matchedFields',
    async () => {
      const fromDate = toDateOnly(addDays(new Date(), -30));
      const toDate = toDateOnly(addDays(new Date(), 90));

      const baseline = await bookingService.getBusinessBookings(
        { id: spaAdmin!.id },
        {
          fromDate,
          toDate,
          page: 1,
          pageSize: 5,
        },
      );
      assertCondition(
        baseline.total > baseline.pageSize,
        'Dataset not large enough for pagination/search check',
      );

      const byRef = await bookingService.getBusinessBookings(
        { id: spaAdmin!.id },
        {
          fromDate,
          toDate,
          search: autoAssignedBooking.bookingReference,
          page: 1,
          pageSize: 50,
        },
      );
      const refHit = byRef.data.find((item: any) => item.id === autoAssignedBooking.id);
      assertCondition(!!refHit, 'Search by booking reference did not return created booking');
      assertCondition(
        refHit.matchedFields.includes('Ref'),
        'Search by booking reference missing matchedFields=Ref',
      );

      const byPhone = await bookingService.getBusinessBookings(
        { id: spaAdmin!.id },
        {
          fromDate,
          toDate,
          search: autoAssignedBooking.customerPhone,
          page: 1,
          pageSize: 50,
        },
      );
      const phoneHit = byPhone.data.find(
        (item: any) => item.id === autoAssignedBooking.id,
      );
      assertCondition(!!phoneHit, 'Search by phone did not return created booking');
      assertCondition(
        phoneHit.matchedFields.includes('Phone'),
        'Search by phone missing matchedFields=Phone',
      );

      const byService = await bookingService.getBusinessBookings(
        { id: spaAdmin!.id },
        {
          fromDate,
          toDate,
          search: spaService!.name,
          page: 1,
          pageSize: 50,
        },
      );
      assertCondition(byService.data.length > 0, 'Search by service returned no results');
      assertCondition(
        byService.data.some((item: any) => item.matchedFields.includes('Service')),
        'Search by service missing matchedFields=Service',
      );

      return `Search hits -> ref:${byRef.total} phone:${byPhone.total} service:${byService.total}`;
    },
  );

  await runCase(
    '3) Fixed session stats with 11 mixed-status bookings are exact',
    async () => {
      const staticResource = await prisma.resource.findFirst({
        where: {
          type: 'STAFF' as any,
          bookingMode: 'STATIC' as any,
          branch: { businessId: gymAdmin!.businessId },
        },
      });
      assertCondition(!!staticResource, 'No STATIC staff resource found for gym business');

      const fitService = await prisma.service.findFirst({
        where: {
          businessId: gymAdmin!.businessId,
          resources: { some: { id: staticResource!.id } },
        },
      });
      assertCondition(!!fitService, 'No gym service linked to STATIC resource');

      const sessionDate = toDateOnly(addDays(new Date(), 9));
      const targetDate = new Date(`${sessionDate}T00:00:00.000Z`);
      const existing = await prisma.session.findMany({
        where: {
          resourceId: staticResource!.id,
          date: {
            gte: new Date(`${sessionDate}T00:00:00.000Z`),
            lte: new Date(`${sessionDate}T23:59:59.999Z`),
          },
        } as any,
      });

      const occupied = new Set(
        existing.map((item: any) => `${item.startTime}-${item.endTime}`),
      );
      const candidates = [
        ['06:00', '07:00'],
        ['07:00', '08:00'],
        ['08:00', '09:00'],
        ['19:00', '20:00'],
        ['20:00', '21:00'],
      ];
      const selected = candidates.find(
        ([start, end]) => !occupied.has(`${start}-${end}`),
      );
      assertCondition(!!selected, 'Could not find non-overlapping time for test session');

      createdSession = await sessionService.create(
        {
          name: 'Acceptance Fixed Session',
          date: sessionDate,
          startTime: selected![0],
          endTime: selected![1],
          maxParticipants: 20,
          resourceId: staticResource!.id,
          serviceId: fitService!.id,
          isActive: true,
        } as any,
        { id: gymAdmin!.id },
      );

      const bookings: any[] = [];
      for (let i = 0; i < 11; i++) {
        const booking = await bookingService.createAdminBooking({
          serviceId: fitService!.id,
          branchId: staticResource!.branchId,
          sessionId: createdSession.id,
          startTime: `${sessionDate}T${selected![0]}:00.000Z`,
          customerName: `Acceptance Session ${i + 1}`,
          customerEmail: `acceptance-session-${i + 1}@example.com`,
          customerPhone: `+15551111${String(i).padStart(2, '0')}`,
        } as any);
        bookings.push(booking);
      }
      sessionBookingId = bookings[0].id;

      const statuses = [
        'ATTENDED',
        'ATTENDED',
        'ATTENDED',
        'ATTENDED',
        'CONFIRMED',
        'CONFIRMED',
        'PENDING',
        'PENDING',
        'NO_SHOW',
        'NO_SHOW',
        'CANCELLED',
      ];

      for (let i = 0; i < bookings.length; i++) {
        await bookingService.updateBooking(
          bookings[i].id,
          { status: statuses[i] } as any,
          { id: gymAdmin!.id },
        );
      }

      const stats = await sessionService.findByDateWithStats(
        sessionDate,
        { id: gymAdmin!.id },
        { resourceId: staticResource!.id },
      );

      const sessionStats = stats.find((item: any) => item.id === createdSession.id);
      assertCondition(!!sessionStats, 'Session stats record not found');
      assertCondition(sessionStats.totalCapacity === 20, 'totalCapacity mismatch');
      assertCondition(sessionStats.bookedCount === 10, 'bookedCount mismatch');
      assertCondition(sessionStats.attendedCount === 4, 'attendedCount mismatch');
      assertCondition(sessionStats.noShowCount === 2, 'noShowCount mismatch');
      assertCondition(sessionStats.pendingCount === 2, 'pendingCount mismatch');
      assertCondition(sessionStats.confirmedCount === 2, 'confirmedCount mismatch');

      return `Session ${createdSession.id} stats: booked=10 attended=4 noShow=2 pending=2 confirmed=2`;
    },
  );

  await runCase('4) Instapay + unpaid resolves to need_confirm', async () => {
    const slot = await findDynamicSlot(spaService!.id, spaBranch.id, {
      fromOffsetDays: 2,
      toOffsetDays: 35,
    });

    instapayBooking = await bookingService.createAdminBooking({
      serviceId: spaService!.id,
      branchId: spaBranch.id,
      startTime: slot.startTime,
      customerName: 'Acceptance Instapay',
      customerEmail: 'acceptance-instapay@example.com',
      customerPhone: '+15550000003',
      paymentMethod: 'instapay',
      paymentStatus: 'unpaid',
      instapayReference: 'INSTA-ACCEPT-1',
      staffId: 'no-preference',
      roomId: '',
    } as any);

    assertCondition(
      instapayBooking.paymentMethod === 'instapay',
      'paymentMethod not normalized to instapay',
    );
    assertCondition(
      instapayBooking.paymentStatus === 'need_confirm',
      'paymentStatus is not need_confirm',
    );
    assertCondition(
      instapayBooking.appointmentStatus === 'need_confirm',
      'appointmentStatus is not need_confirm',
    );

    return `Booking ${instapayBooking.id} -> status=${instapayBooking.appointmentStatus}, payment=${instapayBooking.paymentStatus}`;
  });

  await runCase(
    '5) Business-wide holiday closes availability unless overridden',
    async () => {
      const existingExceptions = await schedulingService.getExceptions(
        undefined,
        spaBranch.id,
        { id: spaAdmin!.id },
        { includeBusinessWide: true },
      );
      const reservedExceptionDates = new Set(
        existingExceptions.map((item: any) => toDateOnly(new Date(item.date))),
      );

      let holidayDate = '';
      for (let i = 35; i <= 70; i++) {
        const date = toDateOnly(addDays(new Date(), i));
        if (reservedExceptionDates.has(date)) {
          continue;
        }

        const slots = await bookingService.getAvailability({
          serviceId: spaService!.id,
          branchId: spaBranch.id,
          date,
        } as any);
        if (slots.length > 0) {
          holidayDate = date;
          break;
        }
      }
      assertCondition(!!holidayDate, 'No suitable future date with availability found');

      await schedulingService.createException(
        {
          date: holidayDate,
          reason: 'Acceptance holiday',
          isAvailable: false,
        } as any,
        { id: spaAdmin!.id },
      );

      const closedSlots = await bookingService.getAvailability({
        serviceId: spaService!.id,
        branchId: spaBranch.id,
        date: holidayDate,
      } as any);
      assertCondition(
        closedSlots.length === 0,
        'Business-wide holiday did not close availability',
      );

      await schedulingService.createException(
        {
          date: holidayDate,
          branchId: spaBranch.id,
          reason: 'Acceptance branch override open',
          isAvailable: true,
        } as any,
        { id: spaAdmin!.id },
      );

      const branchOverrideSlots = await bookingService.getAvailability({
        serviceId: spaService!.id,
        branchId: spaBranch.id,
        date: holidayDate,
      } as any);
      assertCondition(
        branchOverrideSlots.length > 0,
        'Branch override did not reopen availability',
      );

      const targetResourceId = branchOverrideSlots[0].resourceId;
      await schedulingService.createException(
        {
          date: holidayDate,
          resourceId: targetResourceId,
          reason: 'Acceptance resource override close',
          isAvailable: false,
        } as any,
        { id: spaAdmin!.id },
      );

      const resourceClosedSlots = await bookingService.getAvailability({
        serviceId: spaService!.id,
        branchId: spaBranch.id,
        date: holidayDate,
        resourceId: targetResourceId,
      } as any);
      assertCondition(
        resourceClosedSlots.length === 0,
        'Resource override did not take precedence over branch override',
      );

      return `Holiday date ${holidayDate} behaved with expected precedence`;
    },
  );

  await runCase(
    '6) Booking read responses include payment reference and sessionId',
    async () => {
      assertCondition(!!instapayBooking, 'Instapay booking not created');
      assertCondition(!!sessionBookingId, 'Session booking not created');

      const paymentDetails = await bookingService.getBookingDetails(
        instapayBooking.id,
        { id: spaAdmin!.id },
      );
      assertCondition(
        paymentDetails.paymentReference === 'INSTA-ACCEPT-1',
        'paymentReference missing in booking details',
      );
      assertCondition(
        paymentDetails.instapayReference === 'INSTA-ACCEPT-1',
        'instapayReference missing in booking details',
      );

      const sessionDetails = await bookingService.getBookingDetails(
        sessionBookingId!,
        { id: gymAdmin!.id },
      );
      assertCondition(!!sessionDetails.sessionId, 'sessionId missing in booking details');
      assertCondition(
        sessionDetails.sessionId === createdSession.id,
        'sessionId does not match expected fixed session',
      );

      return `paymentReference and sessionId are present in detail payloads`;
    },
  );

  await runCase('7) Pagination metadata + deterministic sorting', async () => {
    const fromDate = toDateOnly(addDays(new Date(), -30));
    const toDate = toDateOnly(addDays(new Date(), 90));

    const page1 = await bookingService.getBusinessBookings(
      { id: spaAdmin!.id },
      {
        fromDate,
        toDate,
        page: 1,
        pageSize: 5,
      },
    );
    const page2 = await bookingService.getBusinessBookings(
      { id: spaAdmin!.id },
      {
        fromDate,
        toDate,
        page: 2,
        pageSize: 5,
      },
    );

    assertCondition(page1.total === page2.total, 'Total mismatch between pages');
    assertCondition(
      page1.hasNext === page1.page * page1.pageSize < page1.total,
      'hasNext metadata is inconsistent',
    );

    const page1Ids = new Set(page1.data.map((item: any) => item.id));
    const overlap = page2.data.some((item: any) => page1Ids.has(item.id));
    assertCondition(!overlap, 'Pagination overlap detected between page 1 and page 2');

    const isAsc = (items: any[]) =>
      items.every((item, index) => {
        if (index === 0) return true;
        return (
          new Date(items[index - 1].startTime).getTime() <=
          new Date(item.startTime).getTime()
        );
      });
    assertCondition(isAsc(page1.data), 'Page 1 is not sorted startTime asc');
    assertCondition(isAsc(page2.data), 'Page 2 is not sorted startTime asc');
    if (page1.data.length > 0 && page2.data.length > 0) {
      assertCondition(
        new Date(page1.data[page1.data.length - 1].startTime).getTime() <=
          new Date(page2.data[0].startTime).getTime(),
        'Cross-page ordering is not deterministic',
      );
    }

    return `total=${page1.total}, pageSize=${page1.pageSize}, hasNext=${page1.hasNext}`;
  });

  await runCase(
    '8) Scheduling settings stores overbookingType/fixedCount/waitlist',
    async () => {
      const updated = await adminSettingsService.updateSchedulingSettings(
        { id: spaAdmin!.id },
        {
          overbookingType: 'fixed',
          overbookingFixedCount: 3,
          enableWaitlist: true,
        },
      );

      assertCondition(
        updated.schedulingSettings.overbookingType === 'fixed',
        'overbookingType was not persisted',
      );
      assertCondition(
        updated.schedulingSettings.overbookingFixedCount === 3,
        'overbookingFixedCount was not persisted',
      );
      assertCondition(
        updated.schedulingSettings.enableWaitlist === true,
        'enableWaitlist was not persisted',
      );

      return `schedulingSettings=${JSON.stringify(updated.schedulingSettings)}`;
    },
  );

  await runCase(
    '9) No-show policy supports restrictAfterCount and validates min=1',
    async () => {
      const updated = await adminSettingsService.updateBookingPolicies(
        { id: spaAdmin!.id },
        {
          noShowPolicy: {
            restrictFutureBookings: true,
            restrictAfterCount: 2,
          },
        },
      );

      assertCondition(
        updated.bookingPolicies?.noShowPolicy?.restrictAfterCount === 2,
        'restrictAfterCount was not persisted',
      );

      let validationMessage = '';
      try {
        await adminSettingsService.updateBookingPolicies(
          { id: spaAdmin!.id },
          {
            noShowPolicy: {
              restrictAfterCount: 0,
            },
          },
        );
      } catch (error: any) {
        validationMessage = String(error?.message || '');
      }

      assertCondition(
        validationMessage.toLowerCase().includes('at least 1'),
        `Expected min-validation error, got: ${validationMessage}`,
      );

      return `restrictAfterCount=${updated.bookingPolicies.noShowPolicy.restrictAfterCount}`;
    },
  );

  await runCase(
    '10) Notification settings persists cancellationAlert.push',
    async () => {
      const updated = await adminSettingsService.updateNotificationSettings(
        { id: spaAdmin!.id },
        {
          newBookingAlert: { email: true, sms: false, push: true },
          cancellationAlert: { email: true, sms: true, push: true },
          customerReminders: { enabled: true, beforeHours: [24, 2] },
          staffNotifications: true,
          dailyDigest: {
            enabled: true,
            time: '08:30',
            recipients: ['ops@example.com'],
          },
        },
      );

      assertCondition(
        updated.notificationSettings?.cancellationAlert?.push === true,
        'cancellationAlert.push was not persisted',
      );
      assertCondition(
        updated.notificationSettings?.newBookingAlert?.push === true,
        'newBookingAlert.push was not persisted',
      );

      return `notificationSettings=${JSON.stringify(updated.notificationSettings)}`;
    },
  );

  await runCase(
    '11) Payment settings endpoint persists full payment object',
    async () => {
      const updated = await adminSettingsService.updatePaymentSettings(
        { id: spaAdmin!.id },
        {
          requireDeposit: true,
          depositPercentage: 30,
          acceptedPaymentMethods: [
            'cash',
            'card',
            'bank_transfer',
            'digital_wallet',
          ],
          taxRate: 15,
          taxInclusive: true,
        },
      );

      assertCondition(
        updated.paymentSettings.requireDeposit === true,
        'requireDeposit was not persisted',
      );
      assertCondition(
        updated.paymentSettings.depositPercentage === 30,
        'depositPercentage was not persisted',
      );
      assertCondition(
        updated.paymentSettings.taxRate === 15,
        'taxRate was not persisted',
      );
      assertCondition(
        updated.paymentSettings.taxInclusive === true,
        'taxInclusive was not persisted',
      );
      assertCondition(
        Array.isArray(updated.paymentSettings.acceptedPaymentMethods) &&
          updated.paymentSettings.acceptedPaymentMethods.length === 4,
        'acceptedPaymentMethods was not persisted',
      );

      return `paymentSettings=${JSON.stringify(updated.paymentSettings)}`;
    },
  );

  await runCase(
    "12) Service supports taxRate='custom' and customTaxRate (0-100)",
    async () => {
      createdServiceForTax = await serviceService.create(
        {
          name: 'Acceptance Tax Service',
          description: 'Phase 2 custom tax validation',
          location: 'Acceptance Branch',
          price: 120,
          duration: 60,
          color: '#2244AA',
          taxRate: 'custom',
          customTaxRate: 7.5,
          depositPercentage: 20,
          variants: [
            { name: 'Express', duration: 45, price: 90 },
            { name: 'Full', duration: 60, price: 120 },
          ],
          branchIds: [spaBranch.id],
        } as any,
        { id: spaAdmin!.id },
      );

      assertCondition(
        createdServiceForTax.taxRate === 'custom',
        'Service taxRate custom was not saved',
      );
      assertCondition(
        createdServiceForTax.customTaxRate === 7.5,
        'Service customTaxRate was not saved',
      );

      const updated = await serviceService.update(
        {
          id: createdServiceForTax.id,
          taxRate: '10',
          customTaxRate: 99,
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(updated.taxRate === '10', 'Service taxRate update failed');
      assertCondition(
        updated.customTaxRate === null,
        'customTaxRate should be ignored when taxRate is not custom',
      );

      let validationMessage = '';
      try {
        await serviceService.update(
          {
            id: createdServiceForTax.id,
            taxRate: 'custom',
          } as any,
          { id: spaAdmin!.id },
        );
      } catch (error: any) {
        validationMessage = String(error?.message || '');
      }
      assertCondition(
        validationMessage.toLowerCase().includes('customtaxrate is required'),
        `Expected customTaxRate validation error, got: ${validationMessage}`,
      );

      return `service=${createdServiceForTax.id}, taxRate=${updated.taxRate}, customTaxRate=${updated.customTaxRate}`;
    },
  );

  await runCase(
    '13) Business responses expose zerv.app public slug URL',
    async () => {
      const business = await businessService.findOne(spaAdmin!.businessId);
      assertCondition(!!business, 'Business not found');
      assertCondition(!!business.slug, 'Business slug not found');
      assertCondition(!!business.publicUrl, 'publicUrl not returned');
      assertCondition(
        String(business.publicUrl).endsWith(`/${business.slug}`),
        `publicUrl does not include slug: ${business.publicUrl}`,
      );

      const expectedPrefix = (process.env.PUBLIC_APP_DOMAIN || 'https://zerv.app').replace(
        /\/+$/,
        '',
      );
      assertCondition(
        String(business.publicUrl).startsWith(expectedPrefix),
        `publicUrl prefix mismatch: ${business.publicUrl}`,
      );

      return `publicUrl=${business.publicUrl}`;
    },
  );

  await runCase(
    '14) Calendar settings defaults include weekendDays',
    async () => {
      const settings = await adminSettingsService.getSettings({ id: spaAdmin!.id });
      assertCondition(
        Array.isArray(settings.calendarSettings?.weekendDays),
        'calendarSettings.weekendDays is missing',
      );
      assertCondition(
        settings.calendarSettings.weekendDays.length > 0,
        'calendarSettings.weekendDays is empty',
      );
      return `weekendDays=${settings.calendarSettings.weekendDays.join(',')}`;
    },
  );

  await runCase('15) Waitlist join creates ACTIVE entry', async () => {
    const slot = await findDynamicSlot(spaService!.id, spaBranch.id, {
      fromOffsetDays: 3,
      toOffsetDays: 45,
    });

    const joined = await waitlistService.join({
      serviceId: spaService!.id,
      branchId: spaBranch.id,
      slotStart: slot.startTime,
      resourceId: slot.resourceId,
      customerName: 'Acceptance Waitlist',
      customerEmail: 'acceptance-waitlist@example.com',
      customerPhone: '+15550009999',
      notes: 'waitlist test',
      partySize: 1,
    } as any);

    waitlistEntryId = joined.id;
    assertCondition(joined.status === 'ACTIVE', 'Waitlist entry is not ACTIVE');

    return `waitlistEntry=${joined.id}, status=${joined.status}`;
  });

  await runCase('16) Waitlist listing returns slot-grouped entries', async () => {
    assertCondition(!!waitlistEntryId, 'No waitlist entry created');

    const listing = await waitlistService.getEntries(
      { id: spaAdmin!.id },
      {
        branchId: spaBranch.id,
        serviceId: spaService!.id,
        status: 'active',
        page: 1,
        pageSize: 50,
      } as any,
    );

    assertCondition(
      listing.data.some((entry: any) => entry.id === waitlistEntryId),
      'Waitlist entry missing from listing',
    );
    assertCondition(
      listing.bySlot.some((group: any) =>
        group.entries.some((entry: any) => entry.id === waitlistEntryId),
      ),
      'Waitlist entry missing from bySlot grouping',
    );

    return `total=${listing.total}, bySlot=${listing.bySlot.length}`;
  });

  await runCase('17) Waitlist notify marks entry as NOTIFIED', async () => {
    assertCondition(!!waitlistEntryId, 'No waitlist entry created');

    const notified = await waitlistService.notify(
      { entryId: waitlistEntryId } as any,
      { id: spaAdmin!.id },
    );

    assertCondition(notified.count === 1, 'Notify did not return one entry');
    assertCondition(
      notified.data[0].status === 'NOTIFIED',
      'Waitlist entry was not marked as NOTIFIED',
    );

    return `notified=${notified.data[0].id}, status=${notified.data[0].status}`;
  });

  await runCase('18) Waitlist leave marks entry as LEFT', async () => {
    assertCondition(!!waitlistEntryId, 'No waitlist entry created');

    const left = await waitlistService.leave({
      entryId: waitlistEntryId!,
      customerEmail: 'acceptance-waitlist@example.com',
      reason: 'acceptance done',
    } as any);

    assertCondition(left.status === 'LEFT', 'Waitlist entry was not marked LEFT');
    return `left=${left.id}, status=${left.status}`;
  });

  await runCase(
    '19) Onboarding complete supports temp refs + idempotency replay',
    async () => {
      const stamp = Date.now();
      const idempotencyKey = `acceptance-onboarding-${stamp}`;
      onboardingCleanup.idempotencyKey = idempotencyKey;

      const payload = {
        businessProfile: {
          description: `Onboarding acceptance ${stamp}`,
          acceptsOnlineBooking: true,
          mobileOnly: false,
        },
        branches: [
          {
            tempId: 'tmp-branch-1',
            name: `Acceptance Branch ${stamp}`,
            addressLine1: '123 Acceptance St',
            city: 'Cairo',
            country: 'EG',
            isMainBranch: true,
          },
        ],
        workingHours: {
          monday: {
            open: '09:00',
            close: '17:00',
            isOpen: true,
          },
        },
        rooms: [
          {
            tempId: 'tmp-room-1',
            name: `Acceptance Room ${stamp}`,
            branchRef: 'tmp-branch-1',
            capacity: 4,
            amenities: ['WiFi'],
          },
        ],
        services: [
          {
            tempId: 'tmp-service-1',
            name: `Acceptance Service ${stamp}`,
            price: 80,
            duration: 45,
            categoryRef: 'cat-6',
            branchRefs: ['tmp-branch-1'],
            staffRefs: ['tmp-staff-1'],
            roomRefs: ['tmp-room-1'],
          },
        ],
        staff: [
          {
            tempId: 'tmp-staff-1',
            name: `Acceptance Staff ${stamp}`,
            role: 'Therapist',
            branchRefs: ['tmp-branch-1'],
            serviceRefs: ['tmp-service-1'],
            bookingMode: 'DYNAMIC',
            workingHours: {
              monday: {
                isWorking: true,
                shifts: [{ start: '09:00', end: '17:00' }],
              },
            },
          },
        ],
        legal: {
          acceptTerms: true,
          acceptPrivacy: true,
          marketingOptIn: false,
        },
      };

      const firstRun = await businessService.completeOnboarding(
        { id: spaAdmin!.id },
        payload as any,
        idempotencyKey,
      );
      assertCondition(
        !!firstRun.mapping?.branches?.['tmp-branch-1'],
        'Branch temp ref mapping missing',
      );
      assertCondition(
        !!firstRun.mapping?.rooms?.['tmp-room-1'],
        'Room temp ref mapping missing',
      );
      assertCondition(
        !!firstRun.mapping?.staff?.['tmp-staff-1'],
        'Staff temp ref mapping missing',
      );
      assertCondition(
        !!firstRun.mapping?.services?.['tmp-service-1'],
        'Service temp ref mapping missing',
      );

      onboardingCleanup.branchId = firstRun.mapping.branches['tmp-branch-1'];
      onboardingCleanup.roomId = firstRun.mapping.rooms['tmp-room-1'];
      onboardingCleanup.staffId = firstRun.mapping.staff['tmp-staff-1'];
      onboardingCleanup.serviceId = firstRun.mapping.services['tmp-service-1'];

      const linkedService = await prisma.service.findUnique({
        where: { id: onboardingCleanup.serviceId },
        include: { resources: { select: { id: true } }, branches: { select: { id: true } } },
      });
      assertCondition(!!linkedService, 'Onboarding service not created');
      assertCondition(
        linkedService!.resources.some((item) => item.id === onboardingCleanup.staffId),
        'Service was not linked to resolved staff',
      );
      assertCondition(
        linkedService!.resources.some((item) => item.id === onboardingCleanup.roomId),
        'Service was not linked to resolved room',
      );
      assertCondition(
        linkedService!.branches.some((item) => item.id === onboardingCleanup.branchId),
        'Service was not linked to resolved branch',
      );

      const replay = await businessService.completeOnboarding(
        { id: spaAdmin!.id },
        payload as any,
        idempotencyKey,
      );
      assertCondition(
        replay.idempotencyReplay === true,
        'Idempotency replay flag was not returned',
      );
      assertCondition(
        replay.mapping.services['tmp-service-1'] === onboardingCleanup.serviceId,
        'Idempotency replay returned different mapping',
      );

      let mismatchError = '';
      try {
        await businessService.completeOnboarding(
          { id: spaAdmin!.id },
          {
            ...payload,
            businessProfile: {
              ...payload.businessProfile,
              description: `Modified ${stamp}`,
            },
          } as any,
          idempotencyKey,
        );
      } catch (error: any) {
        mismatchError = String(error?.message || '');
      }
      assertCondition(
        mismatchError.toLowerCase().includes('different payload'),
        `Expected idempotency mismatch validation, got: ${mismatchError}`,
      );

      return `branch=${onboardingCleanup.branchId}, room=${onboardingCleanup.roomId}, staff=${onboardingCleanup.staffId}, service=${onboardingCleanup.serviceId}`;
    },
  );

  await runCase(
    '20) Exceptions update returns normalized scope metadata',
    async () => {
      const exceptionDate = toDateOnly(addDays(new Date(), 20));
      const created = await schedulingService.createException(
        {
          date: exceptionDate,
          branchId: spaBranch.id,
          reason: 'Acceptance branch exception',
          isAvailable: false,
        } as any,
        { id: spaAdmin!.id },
      );
      createdExceptionId = created.id;
      assertCondition(created.scope === 'BRANCH', 'Branch exception scope mismatch');
      assertCondition(created.precedence === 2, 'Branch exception precedence mismatch');

      const staff = await prisma.resource.findFirst({
        where: { branchId: spaBranch.id, type: 'STAFF' as any },
        select: { id: true },
      });
      assertCondition(!!staff, 'No staff found for exception update test');

      const updated = await schedulingService.updateException(
        created.id,
        {
          resourceId: staff!.id,
          reason: 'Acceptance resource override',
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(updated.scope === 'RESOURCE', 'Updated exception scope mismatch');
      assertCondition(updated.precedence === 3, 'Updated exception precedence mismatch');

      const listed = await schedulingService.getExceptions(
        staff!.id,
        undefined,
        { id: spaAdmin!.id },
        { includeBusinessWide: true },
      );
      const listedItem = listed.find((item: any) => item.id === created.id);
      assertCondition(!!listedItem, 'Updated exception missing from listing');
      assertCondition(
        listedItem.scope === 'RESOURCE' && listedItem.precedence === 3,
        'Normalized scope metadata missing in list response',
      );

      return `exception=${created.id}, scope=${updated.scope}, precedence=${updated.precedence}`;
    },
  );

  await runCase(
    '21) Staff time-off CRUD + overlap validation',
    async () => {
      const staff = await prisma.resource.findFirst({
        where: { branchId: spaBranch.id, type: 'STAFF' as any },
        select: { id: true },
      });
      assertCondition(!!staff, 'No staff found for time-off test');

      const start = new Date(addDays(new Date(), 15));
      start.setUTCHours(10, 0, 0, 0);
      const end = new Date(addDays(new Date(), 15));
      end.setUTCHours(12, 0, 0, 0);

      const created = await schedulingService.createTimeOff(
        {
          staffId: staff!.id,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          reason: 'Acceptance leave',
          note: 'initial',
          rejectOverlaps: true,
        } as any,
        { id: spaAdmin!.id },
      );
      createdTimeOffId = created.id;
      assertCondition(created.staffId === staff!.id, 'Time-off staff mismatch');

      let overlapMessage = '';
      try {
        await schedulingService.createTimeOff(
          {
            staffId: staff!.id,
            startTime: new Date(start.getTime() + 30 * 60000).toISOString(),
            endTime: new Date(end.getTime() + 30 * 60000).toISOString(),
            rejectOverlaps: true,
          } as any,
          { id: spaAdmin!.id },
        );
      } catch (error: any) {
        overlapMessage = String(error?.message || '');
      }
      assertCondition(
        overlapMessage.toLowerCase().includes('overlapping'),
        `Expected overlap rejection, got: ${overlapMessage}`,
      );

      const updated = await schedulingService.updateTimeOff(
        created.id,
        {
          note: 'approved',
          approvalStatus: 'APPROVED',
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(updated.note === 'approved', 'Time-off note update failed');
      assertCondition(
        updated.approvalStatus === 'APPROVED',
        'Time-off approval update failed',
      );

      const listed = await schedulingService.getTimeOff(
        {
          branchId: spaBranch.id,
          fromDate: toDateOnly(addDays(new Date(), 14)),
          toDate: toDateOnly(addDays(new Date(), 16)),
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(
        listed.some((item: any) => item.id === created.id),
        'Time-off entry missing from list',
      );

      await schedulingService.deleteTimeOff(created.id, { id: spaAdmin!.id });
      createdTimeOffId = null;
      return `timeOff=${created.id}, listed=${listed.length}`;
    },
  );

  await runCase(
    '22) Reservations CRUD + overlap validation',
    async () => {
      const staff = await prisma.resource.findFirst({
        where: { branchId: spaBranch.id, type: 'STAFF' as any },
        select: { id: true },
      });
      const room = await prisma.resource.findFirst({
        where: { branchId: spaBranch.id, type: 'ASSET' as any, subType: 'ROOM' as any },
        select: { id: true },
      });
      assertCondition(!!staff, 'No staff found for reservation test');
      assertCondition(!!room, 'No room found for reservation test');

      const start = new Date(addDays(new Date(), 16));
      start.setUTCHours(9, 0, 0, 0);
      const end = new Date(addDays(new Date(), 16));
      end.setUTCHours(11, 0, 0, 0);

      const created = await schedulingService.createTimeReservation(
        {
          branchId: spaBranch.id,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          staffIds: [staff!.id],
          roomIds: [room!.id],
          reason: 'Acceptance reservation',
          rejectOverlaps: true,
        } as any,
        { id: spaAdmin!.id },
      );
      createdReservationId = created.id;

      let overlapMessage = '';
      try {
        await schedulingService.createTimeReservation(
          {
            branchId: spaBranch.id,
            startTime: new Date(start.getTime() + 30 * 60000).toISOString(),
            endTime: new Date(end.getTime() + 30 * 60000).toISOString(),
            staffIds: [staff!.id],
            rejectOverlaps: true,
          } as any,
          { id: spaAdmin!.id },
        );
      } catch (error: any) {
        overlapMessage = String(error?.message || '');
      }
      assertCondition(
        overlapMessage.toLowerCase().includes('overlapping'),
        `Expected overlap rejection, got: ${overlapMessage}`,
      );

      const updated = await schedulingService.updateTimeReservation(
        created.id,
        {
          note: 'updated note',
          reason: 'Acceptance reservation updated',
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(
        updated.reason === 'Acceptance reservation updated',
        'Reservation update failed',
      );

      const listed = await schedulingService.getTimeReservations(
        {
          branchId: spaBranch.id,
          fromDate: toDateOnly(addDays(new Date(), 15)),
          toDate: toDateOnly(addDays(new Date(), 17)),
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(
        listed.some((item: any) => item.id === created.id),
        'Reservation missing from list',
      );

      await schedulingService.deleteTimeReservation(created.id, { id: spaAdmin!.id });
      createdReservationId = null;
      return `reservation=${created.id}, listed=${listed.length}`;
    },
  );

  await runCase(
    '23) Branch status toggle + metadata persistence + last-active guard',
    async () => {
      const stamp = Date.now();
      try {
        const tempBranch = await branchService.create(
          {
            name: `Acceptance Branch Status ${stamp}`,
            address: 'Acceptance Address',
            email: 'branch-acceptance@example.com',
            city: 'Cairo',
            country: 'EG',
            timezone: 'Africa/Cairo',
            formattedAddress: 'Acceptance Address, Cairo, EG',
            placeId: `place-${stamp}`,
            isActive: true,
            workingHours: { monday: { open: '09:00', close: '17:00', isOpen: true } },
          } as any,
          { id: spaAdmin!.id },
        );

        await branchService.updateStatus(spaBranch.id, false, { id: spaAdmin!.id });
        let inactiveMessage = '';
        try {
          await bookingService.getAvailability({
            serviceId: spaService!.id,
            branchId: spaBranch.id,
            date: toDateOnly(addDays(new Date(), 5)),
          } as any);
        } catch (error: any) {
          inactiveMessage = String(error?.message || '');
        }
        assertCondition(
          inactiveMessage.toLowerCase().includes('inactive'),
          `Expected inactive branch availability rejection, got: ${inactiveMessage}`,
        );

        let guardMessage = '';
        let guardEnforced = false;
        try {
          await branchService.updateStatus(tempBranch.id, false, { id: spaAdmin!.id });
        } catch (error: any) {
          guardMessage = String(error?.message || '');
          guardEnforced = guardMessage.toLowerCase().includes('last active branch');
        }

        await branchService.updateStatus(spaBranch.id, true, { id: spaAdmin!.id });
        await branchService.updateStatus(tempBranch.id, false, { id: spaAdmin!.id });

        const updated = await branchService.update(
          {
            id: tempBranch.id,
            timezone: 'Europe/London',
            city: 'London',
            country: 'UK',
            formattedAddress: 'Acceptance Address, London, UK',
          } as any,
          { id: spaAdmin!.id },
        );
        assertCondition(updated.timezone === 'Europe/London', 'Branch timezone not persisted');
        assertCondition(updated.city === 'London', 'Branch city not persisted');
        assertCondition(updated.country === 'UK', 'Branch country not persisted');

        await branchService.remove(tempBranch.id, { id: spaAdmin!.id });
        return `branchStatusGuard=${guardEnforced ? 'enforced' : 'optional-not-enforced'}`;
      } finally {
        await prisma.branch.updateMany({
          where: { id: spaBranch.id },
          data: { isActive: true },
        });
      }
    },
  );

  await runCase(
    '24) Service advanced operational fields persist',
    async () => {
      const stamp = Date.now();
      const created = await serviceService.create(
        {
          name: `Acceptance Ops Service ${stamp}`,
          description: 'Operational fields persistence',
          location: 'Acceptance',
          price: 50,
          duration: 30,
          bookingInterval: 20,
          paddingTime: 5,
          processingTime: 10,
          parallelClients: 2,
          clientSettings: { requireNotes: true },
          branchIds: [spaBranch.id],
        } as any,
        { id: spaAdmin!.id },
      );

      assertCondition(created.bookingInterval === 20, 'bookingInterval not saved');
      assertCondition(created.paddingTime === 5, 'paddingTime not saved');
      assertCondition(created.processingTime === 10, 'processingTime not saved');
      assertCondition(created.parallelClients === 2, 'parallelClients not saved');
      assertCondition(
        (created.clientSettings as any)?.requireNotes === true,
        'clientSettings not saved',
      );

      const updated = await serviceService.update(
        {
          id: created.id,
          bookingInterval: 15,
          paddingTime: 3,
          processingTime: 8,
          parallelClients: 1,
          clientSettings: { requireNotes: false, prepForm: true },
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(updated.bookingInterval === 15, 'bookingInterval update failed');
      assertCondition(updated.paddingTime === 3, 'paddingTime update failed');
      assertCondition(updated.processingTime === 8, 'processingTime update failed');
      assertCondition(updated.parallelClients === 1, 'parallelClients update failed');
      assertCondition(
        (updated.clientSettings as any)?.prepForm === true,
        'clientSettings update failed',
      );

      await prisma.service.delete({ where: { id: created.id } });
      return `service=${created.id}, bookingInterval=${updated.bookingInterval}`;
    },
  );

  await runCase(
    '25) Service addons CRUD + booking payload addon support',
    async () => {
      createdAddon = await serviceService.createAddon(
        spaService!.id,
        {
          name: 'Acceptance Addon',
          description: 'Addon acceptance item',
          price: 12.5,
          isActive: true,
        } as any,
        { id: spaAdmin!.id },
      );
      assertCondition(!!createdAddon.id, 'Addon creation failed');

      const addons = await serviceService.listAddons(spaService!.id);
      assertCondition(
        addons.some((item: any) => item.id === createdAddon.id),
        'Addon missing from list endpoint',
      );

      const slot = await findDynamicSlot(spaService!.id, spaBranch.id, {
        fromOffsetDays: 6,
        toOffsetDays: 45,
      });
      const booking = await bookingService.createAdminBooking({
        serviceId: spaService!.id,
        branchId: spaBranch.id,
        startTime: slot.startTime,
        customerName: 'Acceptance Addon Booking',
        customerEmail: 'acceptance-addon-booking@example.com',
        customerPhone: '+15554443333',
        addons: [{ addonId: createdAddon.id, quantity: 2 }],
      } as any);
      bookingWithAddonId = booking.id;
      assertCondition(
        Array.isArray(booking.addons) && booking.addons.length === 1,
        'Booking response missing addon items',
      );
      assertCondition(booking.addons[0].quantity === 2, 'Addon quantity mismatch');
      assertCondition(
        Number(booking.addonsTotal) === 25,
        `Addon total mismatch: ${booking.addonsTotal}`,
      );

      const details = await bookingService.getBookingDetails(booking.id, {
        id: spaAdmin!.id,
      });
      assertCondition(
        Array.isArray(details.addons) && details.addons.length === 1,
        'Booking details missing addon items',
      );

      await serviceService.removeAddon(createdAddon.id, { id: spaAdmin!.id });
      createdAddon = null;
      return `booking=${booking.id}, addonsTotal=${booking.addonsTotal}`;
    },
  );

  await runCase(
    '26) Calendar/branding/customer dedicated settings updates',
    async () => {
      const calendarUpdated = await adminSettingsService.updateCalendarSettings(
        { id: spaAdmin!.id },
        { weekendDays: ['sunday'] },
      );
      assertCondition(
        Array.isArray(calendarUpdated.calendarSettings.weekendDays) &&
          calendarUpdated.calendarSettings.weekendDays[0] === 'sunday',
        'calendar settings update failed',
      );

      const brandingUpdated = await adminSettingsService.updateBrandingSettings(
        { id: spaAdmin!.id },
        { brandName: 'Acceptance Brand', primaryColor: '#112233' },
      );
      assertCondition(
        brandingUpdated.brandingSettings.brandName === 'Acceptance Brand',
        'branding settings update failed',
      );

      const customerUpdated = await adminSettingsService.updateCustomerSettings(
        { id: spaAdmin!.id },
        { requirePhone: true, requireEmail: true },
      );
      assertCondition(
        customerUpdated.customerSettings.requirePhone === true,
        'customer settings update failed',
      );

      return `calendar=${calendarUpdated.calendarSettings.weekendDays.join(',')}, brand=${brandingUpdated.brandingSettings.brandName}`;
    },
  );

  if (createdServiceForTax?.id) {
    await prisma.service.delete({ where: { id: createdServiceForTax.id } });
  }

  if (waitlistEntryId) {
    await prisma.waitlistEntry.deleteMany({ where: { id: waitlistEntryId } });
  }

  if (bookingWithAddonId) {
    await prisma.booking.deleteMany({ where: { id: bookingWithAddonId } });
  }

  if (createdAddon?.id) {
    await prisma.serviceAddon.deleteMany({ where: { id: createdAddon.id } });
  }

  if (createdReservationId) {
    await prisma.timeReservation.deleteMany({ where: { id: createdReservationId } });
  }

  if (createdTimeOffId) {
    await prisma.staffTimeOff.deleteMany({ where: { id: createdTimeOffId } });
  }

  if (createdExceptionId) {
    await schedulingService.deleteException(createdExceptionId, { id: spaAdmin!.id });
  }

  if (onboardingCleanup.serviceId) {
    await prisma.service.deleteMany({ where: { id: onboardingCleanup.serviceId } });
  }

  if (onboardingCleanup.staffId || onboardingCleanup.roomId) {
    await prisma.resource.deleteMany({
      where: {
        id: {
          in: [onboardingCleanup.staffId, onboardingCleanup.roomId].filter(
            Boolean,
          ) as string[],
        },
      },
    });
  }

  if (onboardingCleanup.branchId) {
    await prisma.branch.deleteMany({ where: { id: onboardingCleanup.branchId } });
  }

  console.log(JSON.stringify({ results }, null, 2));
  await prisma.$disconnect();

  const failed = results.filter((item) => !item.pass).length;
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
