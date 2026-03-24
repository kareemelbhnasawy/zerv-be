import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { BookingService } from 'src/booking/booking.service';
import { PrismaService } from 'src/prisma/prisma.service';

type Result = {
  scenario: string;
  pass: boolean;
  details?: any;
  error?: string;
};

const prisma = new PrismaService();
const bookingService = new BookingService(
  prisma,
  {
    sendBookingConfirmationEmail: async () => undefined,
    sendBookingBusinessAlertEmail: async () => undefined,
  } as any,
  {
    getActiveTokensForUser: async () => [],
    getActiveTokensForBusinessAdmins: async () => [],
    createUserNotification: async () => undefined,
    createBusinessNotification: async () => undefined,
  } as any,
  {
    sendToPushTokens: async () => ({ successCount: 0, failureCount: 0 }),
  } as any,
);

const createdBookingIds: string[] = [];
const createdSessionIds: string[] = [];
const createdServiceIds: string[] = [];
let tempUserId: string | null = null;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function summarizeBooking(booking: any) {
  return {
    id: booking.id,
    staffId: booking.staffId || null,
    roomId: booking.roomId || null,
    sessionId: booking.sessionId || null,
    startTime: booking.startTime,
    endTime: booking.endTime,
    appointmentStatus: booking.appointmentStatus || booking.status,
  };
}

function summarizeSlot(slot: any) {
  if (!slot) {
    return null;
  }

  return {
    startTime: slot.startTime,
    endTime: slot.endTime,
    resourceId: slot.resourceId || null,
    resourceType: slot.resourceType || null,
    sessionId: slot.sessionId || null,
    currentParticipants: slot.currentParticipants ?? null,
    availableSpots: slot.availableSpots ?? null,
  };
}

async function runScenario(
  scenario: string,
  fn: () => Promise<any>,
  results: Result[],
) {
  try {
    const details = await fn();
    results.push({ scenario, pass: true, details });
  } catch (error: any) {
    results.push({
      scenario,
      pass: false,
      error: error?.message || String(error),
    });
  }
}

async function expectThrows(
  fn: () => Promise<any>,
  expectedSubstring: string,
) {
  try {
    await fn();
    return { ok: false, actual: 'did not throw' };
  } catch (error: any) {
    const actual = error?.message || String(error);
    return {
      ok: actual.includes(expectedSubstring),
      actual,
    };
  }
}

async function makeTempUser() {
  const suffix = Date.now();
  const user = await prisma.user.create({
    data: {
      firstName: 'QA',
      lastName: 'Matrix',
      email: `qa-booking-matrix-${suffix}@example.com`,
      password: 'password123',
      verified: true,
      profileComplete: true,
      mobile: `+201${String(suffix).slice(-9)}`,
    },
  });
  tempUserId = user.id;
  return user;
}

async function makeTempRoomOnlyService(room: any) {
  const service = await prisma.service.create({
    data: {
      name: `QA Dynamic Room Only ${Date.now()}`,
      description: 'Temporary asset-only service for QA matrix',
      location: 'QA room-only',
      price: 50,
      duration: 60,
      color: '#225577',
      businessId: room.branch.businessId,
      branches: { connect: [{ id: room.branchId }] },
      resources: { connect: [{ id: room.id }] },
    },
  });
  createdServiceIds.push(service.id);
  return service;
}

async function makeStaticSession(params: {
  resourceId: string;
  serviceId: string;
  date: string;
  startTime: string;
  endTime: string;
  maxParticipants: number;
  name: string;
}) {
  const session = await prisma.session.create({
    data: {
      name: params.name,
      description: 'Temporary QA session',
      date: new Date(`${params.date}T00:00:00.000Z`),
      startTime: params.startTime,
      endTime: params.endTime,
      maxParticipants: params.maxParticipants,
      resourceId: params.resourceId,
      serviceId: params.serviceId,
      price: 0,
      isActive: true,
    },
  });
  createdSessionIds.push(session.id);
  return session;
}

async function cleanup() {
  if (createdBookingIds.length > 0) {
    await prisma.bookingAddon.deleteMany({
      where: { bookingId: { in: createdBookingIds } },
    });
    await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
  }

  if (createdSessionIds.length > 0) {
    await prisma.session.deleteMany({ where: { id: { in: createdSessionIds } } });
  }

  if (createdServiceIds.length > 0) {
    await prisma.service.deleteMany({ where: { id: { in: createdServiceIds } } });
  }

  if (tempUserId) {
    await prisma.user.delete({ where: { id: tempUserId } }).catch(() => undefined);
  }
}

async function main() {
  await prisma.$connect();
  const results: Result[] = [];

  try {
    const user = await makeTempUser();

    const sarah = await prisma.resource.findFirst({
      where: { name: 'Sarah Jones' },
      include: { services: true, branch: { include: { business: true } } },
    });
    const drSara = await prisma.resource.findFirst({
      where: { name: 'Dr. Sara Mohamed' },
      include: { services: true, branch: { include: { business: true } } },
    });
    const drAhmed = await prisma.resource.findFirst({
      where: { name: 'Dr. Ahmed Hassan' },
      include: { services: true, branch: { include: { business: true } } },
    });
    const nina = await prisma.resource.findFirst({
      where: { name: 'Nina Static' },
      include: { services: true, branch: { include: { business: true } } },
    });
    const roomA = await prisma.resource.findFirst({
      where: { name: 'Room A' },
      include: { services: true, branch: { include: { business: true } } },
    });
    const roomC = await prisma.resource.findFirst({
      where: { name: 'Room C (Fixed Sessions)' },
      include: { services: true, branch: { include: { business: true } } },
    });
    const studioA = await prisma.resource.findFirst({
      where: { name: 'Studio A' },
      include: { services: true, branch: { include: { business: true } } },
    });
    const gymBranch = await prisma.branch.findFirst({
      where: { name: 'FitLife Downtown' },
      include: { business: true },
    });
    const gymSpinService = await prisma.service.findFirst({
      where: { name: 'Spin Class', businessId: gymBranch?.businessId },
    });
    const adminSpa = await prisma.admin.findFirst({
      where: { businessId: sarah?.branch.businessId },
    });
    const adminClinic = await prisma.admin.findFirst({
      where: { businessId: drAhmed?.branch.businessId },
    });
    const adminGym = await prisma.admin.findFirst({
      where: { businessId: studioA?.branch.businessId },
    });

    assert(
      sarah &&
        drSara &&
        drAhmed &&
        nina &&
        roomA &&
        roomC &&
        studioA &&
        gymBranch &&
        gymSpinService &&
        adminSpa &&
        adminClinic &&
        adminGym,
      'Missing required seeded data',
    );

    const dynamicStaffServiceId = sarah.services.find(
      (service) => service.name === 'Wellness Consultation',
    )?.id;
    const spaStaticStaffServiceId = nina.services.find(
      (service) => service.name === 'Wellness Consultation',
    )?.id;
    const clinicDynamicServiceId = drSara.services.find(
      (service) => service.name === 'General Consultation',
    )?.id;
    const clinicStaticServiceId = drAhmed.services.find(
      (service) => service.name === 'General Consultation',
    )?.id;
    const spaStaticRoomServiceId = roomC.services.find(
      (service) => service.name === 'Wellness Consultation',
    )?.id;
    const staticRoomServiceId = studioA.services.find(
      (service) => service.name === 'Zumba Class',
    )?.id;
    assert(
      dynamicStaffServiceId &&
        spaStaticStaffServiceId &&
        clinicDynamicServiceId &&
        clinicStaticServiceId &&
        spaStaticRoomServiceId &&
        staticRoomServiceId,
      'Missing required seeded services',
    );

    const roomOnlyService = await makeTempRoomOnlyService(roomA);

    const staffStaticSession = await makeStaticSession({
      resourceId: drAhmed.id,
      serviceId: clinicStaticServiceId,
      date: '2026-03-26',
      startTime: '13:00',
      endTime: '13:30',
      maxParticipants: 5,
      name: 'QA Static Staff Session',
    });

    const roomStaticSession = await makeStaticSession({
      resourceId: studioA.id,
      serviceId: staticRoomServiceId,
      date: '2026-03-26',
      startTime: '15:00',
      endTime: '16:00',
      maxParticipants: 5,
      name: 'QA Static Room Session',
    });

    const spaStaffGuestSession = await makeStaticSession({
      resourceId: nina.id,
      serviceId: spaStaticStaffServiceId,
      date: '2026-03-27',
      startTime: '11:00',
      endTime: '11:30',
      maxParticipants: 5,
      name: 'QA Spa Static Staff Guest Session',
    });

    const spaRoomGuestSession = await makeStaticSession({
      resourceId: roomC.id,
      serviceId: spaStaticRoomServiceId,
      date: '2026-03-27',
      startTime: '14:00',
      endTime: '14:30',
      maxParticipants: 5,
      name: 'QA Spa Static Room Guest Session',
    });

    await runScenario('create-admin-dynamic-staff', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        date: '2026-03-25',
        resourceId: sarah.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No dynamic staff slot found');
      const booking = await bookingService.createAdminBooking({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        startTime: slot.startTime,
        staffId: sarah.id,
        customerName: 'Admin Dynamic Staff',
        customerEmail: 'admin-dynamic-staff@example.com',
        customerPhone: '+201000100001',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-user-dynamic-staff', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: clinicDynamicServiceId,
        branchId: drSara.branchId,
        date: '2026-03-25',
        resourceId: drSara.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No user dynamic staff slot found');
      const booking = await bookingService.createBooking(
        {
          serviceId: clinicDynamicServiceId,
          branchId: drSara.branchId,
          startTime: slot.startTime,
          staffId: drSara.id,
          customerName: 'User Dynamic Staff',
          customerEmail: 'user-dynamic-staff@example.com',
          customerPhone: '+201000100002',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-guest-dynamic-staff', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        date: '2026-04-08',
        resourceId: sarah.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No guest dynamic staff slot found');
      const booking = await bookingService.createGuestBooking({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        startTime: slot.startTime,
        staffId: sarah.id,
        customerName: 'Guest Dynamic Staff',
        customerEmail: 'guest-dynamic-staff@example.com',
        customerPhone: '+201000100003',
      } as any);
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-admin-static-staff', async () => {
      const booking = await bookingService.createAdminBooking({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        sessionId: staffStaticSession.id,
        startTime: '2026-03-26T13:00:00.000Z',
        customerName: 'Admin Static Staff',
        customerEmail: 'admin-static-staff@example.com',
        customerPhone: '+201000100004',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-user-static-staff', async () => {
      const booking = await bookingService.createBooking(
        {
          serviceId: clinicStaticServiceId,
          branchId: drAhmed.branchId,
          sessionId: staffStaticSession.id,
          startTime: '2026-03-26T13:00:00.000Z',
          customerName: 'User Static Staff',
          customerEmail: 'user-static-staff@example.com',
          customerPhone: '+201000100005',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-guest-static-staff', async () => {
      const booking = await bookingService.createGuestBooking({
        serviceId: spaStaticStaffServiceId,
        branchId: nina.branchId,
        sessionId: spaStaffGuestSession.id,
        startTime: '2026-03-27T11:00:00.000Z',
        customerName: 'Guest Static Staff',
        customerEmail: 'guest-static-staff@example.com',
        customerPhone: '+201000100006',
      } as any);
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-admin-dynamic-room', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date: '2026-03-25',
        resourceId: roomA.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No admin dynamic room slot found');
      const booking = await bookingService.createAdminBooking({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        startTime: slot.startTime,
        roomId: roomA.id,
        customerName: 'Admin Dynamic Room',
        customerEmail: 'admin-dynamic-room@example.com',
        customerPhone: '+201000100007',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-user-dynamic-room', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date: '2026-03-27',
        resourceId: roomA.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No user dynamic room slot found');
      const booking = await bookingService.createBooking(
        {
          serviceId: roomOnlyService.id,
          branchId: roomA.branchId,
          startTime: slot.startTime,
          roomId: roomA.id,
          customerName: 'User Dynamic Room',
          customerEmail: 'user-dynamic-room@example.com',
          customerPhone: '+201000100008',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-guest-dynamic-room', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date: '2026-03-28',
        resourceId: roomA.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No guest dynamic room slot found');
      const booking = await bookingService.createGuestBooking({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        startTime: slot.startTime,
        roomId: roomA.id,
        customerName: 'Guest Dynamic Room',
        customerEmail: 'guest-dynamic-room@example.com',
        customerPhone: '+201000100009',
      } as any);
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-admin-static-room', async () => {
      const booking = await bookingService.createAdminBooking({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        sessionId: roomStaticSession.id,
        startTime: '2026-03-26T15:00:00.000Z',
        roomId: studioA.id,
        customerName: 'Admin Static Room',
        customerEmail: 'admin-static-room@example.com',
        customerPhone: '+201000100010',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-user-static-room', async () => {
      const booking = await bookingService.createBooking(
        {
          serviceId: staticRoomServiceId,
          branchId: studioA.branchId,
          sessionId: roomStaticSession.id,
          startTime: '2026-03-26T15:00:00.000Z',
          roomId: studioA.id,
          customerName: 'User Static Room',
          customerEmail: 'user-static-room@example.com',
          customerPhone: '+201000100011',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('create-guest-static-room', async () => {
      const booking = await bookingService.createGuestBooking({
        serviceId: spaStaticRoomServiceId,
        branchId: roomC.branchId,
        sessionId: spaRoomGuestSession.id,
        startTime: '2026-03-27T14:00:00.000Z',
        roomId: roomC.id,
        customerName: 'Guest Static Room',
        customerEmail: 'guest-static-room@example.com',
        customerPhone: '+201000100012',
      } as any);
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('auto-assign-dynamic-staff-user', async () => {
      const booking = await bookingService.createBooking(
        {
          serviceId: dynamicStaffServiceId,
          branchId: sarah.branchId,
          startTime: '2026-04-06T09:00:00.000Z',
          customerName: 'User Auto Staff',
          customerEmail: 'user-auto-staff@example.com',
          customerPhone: '+201000100013',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('auto-assign-dynamic-room-user', async () => {
      const booking = await bookingService.createBooking(
        {
          serviceId: roomOnlyService.id,
          branchId: roomA.branchId,
          startTime: '2026-04-07T10:00:00.000Z',
          customerName: 'User Auto Room',
          customerEmail: 'user-auto-room@example.com',
          customerPhone: '+201000100014',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      return summarizeBooking(booking);
    }, results);

    await runScenario('guest-blocked-when-guest-checkout-disabled', async () => {
      const result = await expectThrows(
        () =>
          bookingService.createGuestBooking({
            serviceId: gymSpinService.id,
            branchId: gymBranch.id,
            startTime: '2026-03-29T07:00:00.000Z',
            customerName: 'Blocked Guest',
            customerEmail: 'blocked-guest@example.com',
            customerPhone: '+201000100015',
          } as any),
        'Guest bookings are not allowed',
      );
      assert(result.ok, result.actual);
      return result.actual;
    }, results);

    await runScenario('dynamic-staff-double-book-rejected', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: clinicDynamicServiceId,
        branchId: drSara.branchId,
        date: '2026-03-30',
        resourceId: drSara.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No dynamic staff double-book slot found');
      const first = await bookingService.createAdminBooking({
        serviceId: clinicDynamicServiceId,
        branchId: drSara.branchId,
        startTime: slot.startTime,
        staffId: drSara.id,
        customerName: 'First Dynamic Staff',
        customerEmail: 'first-dynamic-staff@example.com',
        customerPhone: '+201000100016',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(first.id);
      const second = await expectThrows(
        () =>
          bookingService.createAdminBooking({
            serviceId: clinicDynamicServiceId,
            branchId: drSara.branchId,
            startTime: slot.startTime,
            staffId: drSara.id,
            customerName: 'Second Dynamic Staff',
            customerEmail: 'second-dynamic-staff@example.com',
            customerPhone: '+201000100017',
            status: 'CONFIRMED',
          }),
        'Selected staff is not available',
      );
      assert(second.ok, second.actual);
      return second.actual;
    }, results);

    await runScenario('dynamic-room-double-book-rejected', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date: '2026-03-30',
        resourceId: roomA.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No dynamic room double-book slot found');
      const first = await bookingService.createAdminBooking({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        startTime: slot.startTime,
        roomId: roomA.id,
        customerName: 'First Dynamic Room',
        customerEmail: 'first-dynamic-room@example.com',
        customerPhone: '+201000100018',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(first.id);
      const second = await expectThrows(
        () =>
          bookingService.createAdminBooking({
            serviceId: roomOnlyService.id,
            branchId: roomA.branchId,
            startTime: slot.startTime,
            roomId: roomA.id,
            customerName: 'Second Dynamic Room',
            customerEmail: 'second-dynamic-room@example.com',
            customerPhone: '+201000100019',
            status: 'CONFIRMED',
          }),
        'Selected room is not available',
      );
      assert(second.ok, second.actual);
      return second.actual;
    }, results);

    await runScenario('static-staff-capacity-limit-rejected', async () => {
      const capSession = await makeStaticSession({
        resourceId: drAhmed.id,
        serviceId: clinicStaticServiceId,
        date: '2026-03-31',
        startTime: '11:00',
        endTime: '11:30',
        maxParticipants: 1,
        name: 'QA Cap Staff Session',
      });
      const first = await bookingService.createAdminBooking({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        sessionId: capSession.id,
        startTime: '2026-03-31T11:00:00.000Z',
        customerName: 'Cap Staff 1',
        customerEmail: 'cap-staff-1@example.com',
        customerPhone: '+201000100020',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(first.id);
      const second = await expectThrows(
        () =>
          bookingService.createAdminBooking({
            serviceId: clinicStaticServiceId,
            branchId: drAhmed.branchId,
            sessionId: capSession.id,
            startTime: '2026-03-31T11:00:00.000Z',
            customerName: 'Cap Staff 2',
            customerEmail: 'cap-staff-2@example.com',
            customerPhone: '+201000100021',
            status: 'CONFIRMED',
          }),
        'fully booked',
      );
      assert(second.ok, second.actual);
      return second.actual;
    }, results);

    await runScenario('static-room-capacity-limit-rejected', async () => {
      const capSession = await makeStaticSession({
        resourceId: roomC.id,
        serviceId: spaStaticRoomServiceId,
        date: '2026-03-31',
        startTime: '14:00',
        endTime: '14:30',
        maxParticipants: 1,
        name: 'QA Cap Room Session',
      });
      const first = await bookingService.createAdminBooking({
        serviceId: spaStaticRoomServiceId,
        branchId: roomC.branchId,
        sessionId: capSession.id,
        startTime: '2026-03-31T14:00:00.000Z',
        roomId: roomC.id,
        customerName: 'Cap Room 1',
        customerEmail: 'cap-room-1@example.com',
        customerPhone: '+201000100022',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(first.id);
      const second = await expectThrows(
        () =>
          bookingService.createAdminBooking({
            serviceId: spaStaticRoomServiceId,
            branchId: roomC.branchId,
            sessionId: capSession.id,
            startTime: '2026-03-31T14:00:00.000Z',
            roomId: roomC.id,
            customerName: 'Cap Room 2',
            customerEmail: 'cap-room-2@example.com',
            customerPhone: '+201000100023',
            status: 'CONFIRMED',
          }),
        'fully booked',
      );
      assert(second.ok, second.actual);
      return second.actual;
    }, results);

    await runScenario('static-room-overbooking-allows-up-to-effective-capacity', async () => {
      const overbookSession = await makeStaticSession({
        resourceId: studioA.id,
        serviceId: staticRoomServiceId,
        date: '2026-03-31',
        startTime: '18:00',
        endTime: '19:00',
        maxParticipants: 10,
        name: 'QA Overbook Room Session',
      });
      const createdIds: string[] = [];

      for (let index = 0; index < 11; index += 1) {
        const booking = await bookingService.createAdminBooking({
          serviceId: staticRoomServiceId,
          branchId: studioA.branchId,
          sessionId: overbookSession.id,
          startTime: '2026-03-31T18:00:00.000Z',
          roomId: studioA.id,
          customerName: `Overbook Room ${index + 1}`,
          customerEmail: `overbook-room-${index + 1}@example.com`,
          customerPhone: `+20100011${String(index).padStart(4, '0')}`,
          status: 'CONFIRMED',
        });
        createdIds.push(booking.id);
      }

      createdBookingIds.push(...createdIds);

      const twelfth = await expectThrows(
        () =>
          bookingService.createAdminBooking({
            serviceId: staticRoomServiceId,
            branchId: studioA.branchId,
            sessionId: overbookSession.id,
            startTime: '2026-03-31T18:00:00.000Z',
            roomId: studioA.id,
            customerName: 'Overbook Room 12',
            customerEmail: 'overbook-room-12@example.com',
            customerPhone: '+201000119999',
            status: 'CONFIRMED',
          }),
        'fully booked',
      );
      assert(twelfth.ok, twelfth.actual);

      const availability = await bookingService.getAvailability({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        date: '2026-03-31',
        resourceId: studioA.id,
      });
      const slot = availability.find(
        (item) => item.sessionId === overbookSession.id,
      );
      assert(!slot, 'Overbooked session should disappear once effective capacity is reached');

      return {
        createdCount: createdIds.length,
        rejectedAt: 12,
        rejection: twelfth.actual,
      };
    }, results);

    await runScenario('dynamic-staff-slot-removed-after-booking', async () => {
      const date = '2026-04-01';
      const before = await bookingService.getAvailability({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        date,
        resourceId: sarah.id,
      });
      const slot = before.find((item) => !item.sessionId);
      assert(slot, 'No dynamic staff availability slot to remove');
      const booking = await bookingService.createAdminBooking({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        startTime: slot.startTime,
        staffId: sarah.id,
        customerName: 'Removal Dynamic Staff',
        customerEmail: 'removal-dynamic-staff@example.com',
        customerPhone: '+201000100024',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      const after = await bookingService.getAvailability({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        date,
        resourceId: sarah.id,
      });
      return {
        before: summarizeSlot(slot),
        removed: !after.some(
          (item) => !item.sessionId && item.startTime === slot.startTime,
        ),
      };
    }, results);

    await runScenario('dynamic-staff-slot-restored-after-cancel', async () => {
      const date = '2026-04-10';
      const before = await bookingService.getAvailability({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        date,
        resourceId: sarah.id,
      });
      const slot = before.find((item) => !item.sessionId);
      assert(slot, 'No dynamic staff availability slot to restore');
      const booking = await bookingService.createBooking(
        {
          serviceId: dynamicStaffServiceId,
          branchId: sarah.branchId,
          startTime: slot.startTime,
          staffId: sarah.id,
          customerName: 'Restore Dynamic Staff',
          customerEmail: 'restore-dynamic-staff@example.com',
          customerPhone: '+201000100034',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      await bookingService.cancelBooking(booking.id, user.id);
      const after = await bookingService.getAvailability({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        date,
        resourceId: sarah.id,
      });
      return {
        slot: summarizeSlot(slot),
        restored: after.some(
          (item) => !item.sessionId && item.startTime === slot.startTime,
        ),
      };
    }, results);

    await runScenario('dynamic-room-slot-removed-after-booking', async () => {
      const date = '2026-04-01';
      const before = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date,
        resourceId: roomA.id,
      });
      const slot = before.find((item) => !item.sessionId);
      assert(slot, 'No dynamic room availability slot to remove');
      const booking = await bookingService.createAdminBooking({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        startTime: slot.startTime,
        roomId: roomA.id,
        customerName: 'Removal Dynamic Room',
        customerEmail: 'removal-dynamic-room@example.com',
        customerPhone: '+201000100025',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      const after = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date,
        resourceId: roomA.id,
      });
      return {
        before: summarizeSlot(slot),
        removed: !after.some(
          (item) => !item.sessionId && item.startTime === slot.startTime,
        ),
      };
    }, results);

    await runScenario('dynamic-room-slot-restored-after-cancel', async () => {
      const date = '2026-04-10';
      const before = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date,
        resourceId: roomA.id,
      });
      const slot = before.find((item) => !item.sessionId);
      assert(slot, 'No dynamic room availability slot to restore');
      const booking = await bookingService.createBooking(
        {
          serviceId: roomOnlyService.id,
          branchId: roomA.branchId,
          startTime: slot.startTime,
          roomId: roomA.id,
          customerName: 'Restore Dynamic Room',
          customerEmail: 'restore-dynamic-room@example.com',
          customerPhone: '+201000100035',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      await bookingService.cancelBooking(booking.id, user.id);
      const after = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date,
        resourceId: roomA.id,
      });
      return {
        slot: summarizeSlot(slot),
        restored: after.some(
          (item) => !item.sessionId && item.startTime === slot.startTime,
        ),
      };
    }, results);

    await runScenario('static-staff-capacity-updates-after-booking', async () => {
      const before = await bookingService.getAvailability({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        date: '2026-03-26',
        resourceId: drAhmed.id,
      });
      const slot = before.find((item) => item.sessionId === staffStaticSession.id);
      assert(slot, 'No staff static session slot');
      const booking = await bookingService.createAdminBooking({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        sessionId: staffStaticSession.id,
        startTime: '2026-03-26T13:00:00.000Z',
        customerName: 'Capacity Staff',
        customerEmail: 'capacity-staff@example.com',
        customerPhone: '+201000100026',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      const after = await bookingService.getAvailability({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        date: '2026-03-26',
        resourceId: drAhmed.id,
      });
      const afterSlot = after.find((item) => item.sessionId === staffStaticSession.id);
      return {
        before: summarizeSlot(slot),
        after: summarizeSlot(afterSlot),
      };
    }, results);

    await runScenario('static-staff-capacity-restored-after-cancel', async () => {
      const cancelSession = await makeStaticSession({
        resourceId: drAhmed.id,
        serviceId: clinicStaticServiceId,
        date: '2026-04-11',
        startTime: '13:00',
        endTime: '13:30',
        maxParticipants: 2,
        name: 'Restore Staff Capacity Session',
      });
      const before = await bookingService.getAvailability({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        date: '2026-04-11',
        resourceId: drAhmed.id,
      });
      const slot = before.find((item) => item.sessionId === cancelSession.id);
      assert(slot, 'No staff static session slot to restore');
      const booking = await bookingService.createBooking(
        {
          serviceId: clinicStaticServiceId,
          branchId: drAhmed.branchId,
          sessionId: cancelSession.id,
          startTime: '2026-04-11T13:00:00.000Z',
          staffId: drAhmed.id,
          customerName: 'Restore Static Staff',
          customerEmail: 'restore-static-staff@example.com',
          customerPhone: '+201000100036',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      await bookingService.cancelBooking(booking.id, user.id);
      const after = await bookingService.getAvailability({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        date: '2026-04-11',
        resourceId: drAhmed.id,
      });
      const afterSlot = after.find((item) => item.sessionId === cancelSession.id);
      return {
        before: summarizeSlot(slot),
        after: summarizeSlot(afterSlot),
      };
    }, results);

    await runScenario('static-room-capacity-updates-after-booking', async () => {
      const before = await bookingService.getAvailability({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        date: '2026-03-26',
        resourceId: studioA.id,
      });
      const slot = before.find((item) => item.sessionId === roomStaticSession.id);
      assert(slot, 'No room static session slot');
      const booking = await bookingService.createAdminBooking({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        sessionId: roomStaticSession.id,
        startTime: '2026-03-26T15:00:00.000Z',
        roomId: studioA.id,
        customerName: 'Capacity Room',
        customerEmail: 'capacity-room@example.com',
        customerPhone: '+201000100027',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      const after = await bookingService.getAvailability({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        date: '2026-03-26',
        resourceId: studioA.id,
      });
      const afterSlot = after.find((item) => item.sessionId === roomStaticSession.id);
      return {
        before: summarizeSlot(slot),
        after: summarizeSlot(afterSlot),
      };
    }, results);

    await runScenario('static-room-capacity-restored-after-cancel', async () => {
      const cancelSession = await makeStaticSession({
        resourceId: studioA.id,
        serviceId: staticRoomServiceId,
        date: '2026-04-11',
        startTime: '18:00',
        endTime: '19:00',
        maxParticipants: 2,
        name: 'Restore Room Capacity Session',
      });
      const before = await bookingService.getAvailability({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        date: '2026-04-11',
        resourceId: studioA.id,
      });
      const slot = before.find((item) => item.sessionId === cancelSession.id);
      assert(slot, 'No room static session slot to restore');
      const booking = await bookingService.createBooking(
        {
          serviceId: staticRoomServiceId,
          branchId: studioA.branchId,
          sessionId: cancelSession.id,
          startTime: '2026-04-11T18:00:00.000Z',
          roomId: studioA.id,
          customerName: 'Restore Static Room',
          customerEmail: 'restore-static-room@example.com',
          customerPhone: '+201000100037',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      await bookingService.cancelBooking(booking.id, user.id);
      const after = await bookingService.getAvailability({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        date: '2026-04-11',
        resourceId: studioA.id,
      });
      const afterSlot = after.find((item) => item.sessionId === cancelSession.id);
      return {
        before: summarizeSlot(slot),
        after: summarizeSlot(afterSlot),
      };
    }, results);

    await runScenario('admin-reschedule-dynamic-staff', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        date: '2026-04-02',
        resourceId: sarah.id,
      });
      const [first, second] = availability.filter((item) => !item.sessionId);
      assert(first && second, 'Need two dynamic staff slots');
      const booking = await bookingService.createAdminBooking({
        serviceId: dynamicStaffServiceId,
        branchId: sarah.branchId,
        startTime: first.startTime,
        staffId: sarah.id,
        customerName: 'Reschedule Dynamic Staff',
        customerEmail: 'reschedule-dynamic-staff@example.com',
        customerPhone: '+201000100028',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      const updated = await bookingService.rescheduleBooking(
        booking.id,
        { startTime: second.startTime, staffId: sarah.id },
        undefined,
        { id: adminSpa.id },
      );
      return summarizeBooking(updated);
    }, results);

    await runScenario('admin-reschedule-static-staff', async () => {
      const original = await bookingService.createAdminBooking({
        serviceId: clinicStaticServiceId,
        branchId: drAhmed.branchId,
        sessionId: 'cmmy347xb00c88za77syapfn9',
        startTime: '2026-03-23T09:00:00.000Z',
        customerName: 'Reschedule Static Staff',
        customerEmail: 'reschedule-static-staff@example.com',
        customerPhone: '+201000100029',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(original.id);
      const updated = await bookingService.rescheduleBooking(
        original.id,
        { startTime: '2026-03-24T09:00:00.000Z', staffId: drAhmed.id },
        undefined,
        { id: adminClinic.id },
      );
      return summarizeBooking(updated);
    }, results);

    await runScenario('admin-reschedule-dynamic-room', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        date: '2026-04-02',
        resourceId: roomA.id,
      });
      const [first, second] = availability.filter((item) => !item.sessionId);
      assert(first && second, 'Need two dynamic room slots');
      const booking = await bookingService.createAdminBooking({
        serviceId: roomOnlyService.id,
        branchId: roomA.branchId,
        startTime: first.startTime,
        roomId: roomA.id,
        customerName: 'Reschedule Dynamic Room',
        customerEmail: 'reschedule-dynamic-room@example.com',
        customerPhone: '+201000100030',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(booking.id);
      const updated = await bookingService.rescheduleBooking(
        booking.id,
        { startTime: second.startTime, roomId: roomA.id },
        undefined,
        { id: adminSpa.id },
      );
      return summarizeBooking(updated);
    }, results);

    await runScenario('admin-reschedule-static-room', async () => {
      const firstSession = await makeStaticSession({
        resourceId: studioA.id,
        serviceId: staticRoomServiceId,
        date: '2026-04-03',
        startTime: '09:00',
        endTime: '10:00',
        maxParticipants: 5,
        name: 'Reschedule Room A',
      });
      const secondSession = await makeStaticSession({
        resourceId: studioA.id,
        serviceId: staticRoomServiceId,
        date: '2026-04-04',
        startTime: '09:00',
        endTime: '10:00',
        maxParticipants: 5,
        name: 'Reschedule Room B',
      });
      const original = await bookingService.createAdminBooking({
        serviceId: staticRoomServiceId,
        branchId: studioA.branchId,
        sessionId: firstSession.id,
        startTime: '2026-04-03T09:00:00.000Z',
        roomId: studioA.id,
        customerName: 'Reschedule Static Room',
        customerEmail: 'reschedule-static-room@example.com',
        customerPhone: '+201000100031',
        status: 'CONFIRMED',
      });
      createdBookingIds.push(original.id);
      const updated = await bookingService.rescheduleBooking(
        original.id,
        { startTime: '2026-04-04T09:00:00.000Z', roomId: studioA.id },
        undefined,
        { id: adminGym.id },
      );
      return summarizeBooking(updated);
    }, results);

    await runScenario('user-cancel-dynamic-staff', async () => {
      const availability = await bookingService.getAvailability({
        serviceId: clinicDynamicServiceId,
        branchId: drSara.branchId,
        date: '2026-04-09',
        resourceId: drSara.id,
      });
      const slot = availability.find((item) => !item.sessionId);
      assert(slot, 'No cancel dynamic slot');
      const booking = await bookingService.createBooking(
        {
          serviceId: clinicDynamicServiceId,
          branchId: drSara.branchId,
          startTime: slot.startTime,
          staffId: drSara.id,
          customerName: 'Cancel Dynamic Staff',
          customerEmail: 'cancel-dynamic-staff@example.com',
          customerPhone: '+201000100032',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      const updated = await bookingService.cancelBooking(booking.id, user.id);
      return { id: updated.id, status: updated.status };
    }, results);

    await runScenario('user-cancel-static-room', async () => {
      const cancelSession = await makeStaticSession({
        resourceId: studioA.id,
        serviceId: staticRoomServiceId,
        date: '2026-04-05',
        startTime: '12:00',
        endTime: '13:00',
        maxParticipants: 5,
        name: 'Cancel Static Room',
      });
      const booking = await bookingService.createBooking(
        {
          serviceId: staticRoomServiceId,
          branchId: studioA.branchId,
          sessionId: cancelSession.id,
          startTime: '2026-04-05T12:00:00.000Z',
          roomId: studioA.id,
          customerName: 'Cancel Static Room',
          customerEmail: 'cancel-static-room@example.com',
          customerPhone: '+201000100033',
        } as any,
        user.id,
      );
      createdBookingIds.push(booking.id);
      const updated = await bookingService.cancelBooking(booking.id, user.id);
      return { id: updated.id, status: updated.status };
    }, results);

    console.log(JSON.stringify({ results }, null, 2));
  } finally {
    await cleanup();
    await prisma.$disconnect();
  }
}

main().catch(async (error) => {
  console.error(JSON.stringify({ fatal: error?.message || String(error) }, null, 2));
  await cleanup().catch(() => undefined);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
