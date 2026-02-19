import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...');

  // 1. Clean up to ensure idempotency and avoid duplicates on re-runs
  try {
    console.log('Cleaning up existing data...');
    // Delete in order of foreign key constraints (child first)
    await prisma.review.deleteMany();
    await prisma.schedule.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.resourceAssignment.deleteMany();

    await prisma.resource.deleteMany();
    await prisma.service.deleteMany();
    await prisma.branch.deleteMany();
    // await prisma.requestChange.deleteMany().catch(() => {}); // Safety check if model exists? It's BusinessChangeRequest in schema
    await prisma.businessChangeRequest.deleteMany();

    await prisma.admin.deleteMany();
    await prisma.business.deleteMany();

    await prisma.category.deleteMany();
    await prisma.user.deleteMany();
    console.log('Cleanup complete.');
  } catch (e) {
    console.warn(
      'Cleanup warning (some tables might be missing or have constraints):',
      e,
    );
  }

  // 2. Create Categories
  const categories = [
    { name: 'Spa & Wellness' },
    { name: 'Hair Salon' },
    { name: 'Barbershop' },
    { name: 'Gym & Fitness' },
    { name: 'Dental Clinic' },
  ];

  const createdCategories: any[] = [];
  for (const cat of categories) {
    const c = await prisma.category.create({ data: cat });
    createdCategories.push(c);
  }
  console.log(`✅ Seeded ${createdCategories.length} categories`);

  // 3. Create Users
  const passwordHash = await bcrypt.hash('password123', 10);

  // Admin User (Owner)
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@bookly.com',
      password: passwordHash,
      firstName: 'Admin',
      lastName: 'User',
      mobile: '+201000000000',
      verified: true,
    },
  });

  // Customer Users
  const customer1 = await prisma.user.create({
    data: {
      email: 'jane@example.com',
      password: passwordHash,
      firstName: 'Jane',
      lastName: 'Doe',
      mobile: '+201234567890',
      verified: true,
      profileComplete: true,
    },
  });

  const customer2 = await prisma.user.create({
    data: {
      email: 'john@example.com',
      password: passwordHash,
      firstName: 'John',
      lastName: 'Smith',
      mobile: '+2019987654321', // Fixed mobile unique constraint if any
      verified: true,
      profileComplete: true,
    },
  });
  console.log('✅ Seeded users');

  // 4. Create Business 1: Luxe Spa & Wellness
  const spa = await prisma.business.create({
    data: {
      name: 'Luxe Spa & Wellness',
      email: 'spa@bookly.com',
      description: 'Premium spa services in the heart of the city.',
      approved: true,
      settings: {
        create: {
          bookingPolicies: {
            advanceBookingDays: 30,
            cancellationHours: 24,
            autoConfirmation: true,
          },
          paymentSettings: {
            requirePayment: false,
            acceptedMethods: ['cash', 'card'],
          },
          notificationSettings: { emailEnabled: true },
          schedulingSettings: { bufferTime: 15 },
          customerSettings: { allowGuestBooking: true },
        },
      },
    },
  });

  // Link Admin to Business
  await prisma.admin.create({
    data: {
      name: 'Spa Manager',
      email: 'spa-admin@bookly.com',
      password: passwordHash,
      business: { connect: { id: spa.id } },
      isOwner: true,
      verified: true,
    },
  });

  // Services
  const massageService = await prisma.service.create({
    data: {
      name: 'Swedish Massage',
      description: 'Relaxing full body massage',
      duration: 60,
      price: 150,
      business: { connect: { id: spa.id } },
      categories: { connect: { id: createdCategories[0].id } },
      location: 'Main branch',
    },
  });

  const facialService = await prisma.service.create({
    data: {
      name: 'Deep Cleansing Facial',
      description: 'Rejuvenating facial treatment',
      duration: 45,
      price: 100,
      business: { connect: { id: spa.id } },
      categories: { connect: { id: createdCategories[0].id } },
      location: 'Main branch',
    },
  });

  // Branches
  const downtownBranch = await prisma.branch.create({
    data: {
      name: 'Downtown Branch',
      address: '123 Main St, KUL',
      mobile: '+201000000001',
      business: { connect: { id: spa.id } },
    },
  });

  // Resources (Staff)
  const staffSarah = await prisma.resource.create({
    data: {
      name: 'Sarah Jones',
      type: 'STAFF',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 30,
      services: {
        connect: [{ id: massageService.id }, { id: facialService.id }],
      },
    },
  });

  const staffMike = await prisma.resource.create({
    data: {
      name: 'Mike Smith',
      type: 'STAFF',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 60,
      services: { connect: [{ id: massageService.id }] },
    },
  });

  // Resources (Assets/Rooms)
  const roomA = await prisma.resource.create({
    data: {
      name: 'Room A',
      type: 'ASSET',
      description: 'Quiet massage room',
      branch: { connect: { id: downtownBranch.id } },
      services: { connect: [{ id: massageService.id }] },
    },
  });

  console.log(
    '✅ Seeded spa business with branch, services, resources, and settings',
  );

  // 5. Create Schedules (Availability)

  // Sarah: Mon-Fri 09:00-17:00
  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.create({
      data: {
        resourceId: staffSarah.id,
        dayOfWeek: day,
        startTime: '09:00',
        endTime: '17:00',
      },
    });
  }

  // Mike: Mon-Fri 10:00-18:00
  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.create({
      data: {
        resourceId: staffMike.id,
        dayOfWeek: day,
        startTime: '10:00',
        endTime: '18:00',
      },
    });
  }
  console.log('✅ Seeded schedules');

  // 6. Resource Assignments (Shared Asset Logic)
  console.log('🔗 Creating Resource Assignments for Shared Room A...');

  // Sarah -> Room A (Mon 09:00-17:00)
  await prisma.resourceAssignment.create({
    data: {
      staffId: staffSarah.id,
      assetId: roomA.id,
      dayOfWeek: 1, // Mon
      startTime: '09:00',
      endTime: '17:00',
    },
  });

  // Mike -> Room A (Mon 09:00-17:00) - Shared use setup
  await prisma.resourceAssignment.create({
    data: {
      staffId: staffMike.id,
      assetId: roomA.id,
      dayOfWeek: 1, // Mon
      startTime: '09:00',
      endTime: '17:00',
    },
  });
  console.log('✅ Assigned Sarah and Mike to Room A (Shared Asset Test)');

  // 7. Create Bookings (Past & Future)
  const today = new Date();

  // Past booking
  await prisma.booking.create({
    data: {
      startTime: new Date(today.getTime() - 86400000 * 2), // 2 days ago
      endTime: new Date(today.getTime() - 86400000 * 2 + 3600000),
      status: 'COMPLETED',
      user: { connect: { id: customer1.id } },
      service: { connect: { id: massageService.id } },
      branch: { connect: { id: downtownBranch.id } },
      resource: { connect: { id: staffSarah.id } },
      notes: 'Past booking',
    },
  });

  // Future bookings for pagination
  const futureBookings = [];
  for (let i = 1; i <= 20; i++) {
    const start = new Date(today.getTime() + 86400000 * i);
    start.setHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 3600000);

    futureBookings.push({
      startTime: start,
      endTime: end,
      status: 'CONFIRMED',
      userId: i % 2 === 0 ? customer1.id : customer2.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      notes: `Future booking ${i}`,
    });
  }

  await prisma.booking.createMany({ data: futureBookings as any });
  console.log('✅ Seeded 20+ bookings for pagination testing');

  // 8. Create Reviews
  await prisma.review.create({
    data: {
      business: { connect: { id: spa.id } },
      user: { connect: { id: customer1.id } },
      rating: 5,
      comment: 'Amazing experience! Sarah is the best.',
    },
  });

  await prisma.review.create({
    data: {
      business: { connect: { id: spa.id } },
      user: { connect: { id: customer2.id } },
      rating: 4,
      comment: 'Very good, but parking was hard.',
    },
  });
  console.log('✅ Seeded reviews');

  // 9. Create Second Business (The Barbershop)
  console.log('💈 Seeding Barbershop Business...');
  const barbershop = await prisma.business.create({
    data: {
      name: 'The Barbershop',
      email: 'barber@bookly.com',
      description: 'Classic cuts and shaves.',
      approved: true,
      settings: {
        create: {
          bookingPolicies: {
            advanceBookingDays: 14,
            cancellationHours: 12,
            autoConfirmation: true,
          },
          paymentSettings: { requirePayment: true, acceptedMethods: ['cash'] },
          notificationSettings: { emailEnabled: true },
          schedulingSettings: { bufferTime: 10 },
          customerSettings: { allowGuestBooking: false },
        },
      },
    },
  });

  // Admin for Barbershop
  await prisma.admin.create({
    data: {
      name: 'Barber Owner',
      email: 'barber-admin@bookly.com',
      password: passwordHash,
      business: { connect: { id: barbershop.id } },
      isOwner: true,
      verified: true,
    },
  });

  // Barbershop Service
  const haircutService = await prisma.service.create({
    data: {
      name: 'Classic Haircut',
      duration: 30,
      price: 25,
      business: { connect: { id: barbershop.id } },
      location: 'Main St',
    },
  });

  // Barbershop Branch
  const barberBranch = await prisma.branch.create({
    data: {
      name: 'Main Barber Shop',
      address: '456 High St',
      mobile: '+201000000099',
      business: { connect: { id: barbershop.id } },
    },
  });

  // Barbershop Staff
  const staffJack = await prisma.resource.create({
    data: {
      name: 'Jack the Barber',
      type: 'STAFF',
      branch: { connect: { id: barberBranch.id } },
      services: { connect: [{ id: haircutService.id }] },
    },
  });

  // Barbershop Schedule
  await prisma.schedule.create({
    data: {
      resourceId: staffJack.id,
      dayOfWeek: 1,
      startTime: '10:00',
      endTime: '18:00',
    },
  });
  console.log('✅ Seeded Barbershop');

  console.log('🌱 Seeding completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
