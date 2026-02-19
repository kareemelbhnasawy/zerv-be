import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...');

  // 1. Clean up
  try {
    console.log('Cleaning up existing data...');
    await prisma.review.deleteMany();
    await prisma.schedule.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.resourceAssignment.deleteMany();
    await prisma.resource.deleteMany();
    await prisma.service.deleteMany();
    await prisma.branch.deleteMany();
    // await prisma.businessChangeRequest.deleteMany(); // May typically fail if table doesn't exist yet in some dev envs
    await prisma.admin.deleteMany();
    await prisma.business.deleteMany();
    await prisma.socialLink.deleteMany();
    await prisma.category.deleteMany();
    await prisma.user.deleteMany();
    console.log('Cleanup complete.');
  } catch (e) {
    console.warn('Cleanup warning (tables might be missing):', e);
  }

  // 2. Create Categories
  const categories = [
    { name: 'Spa & Wellness', icon: 'spa', slug: 'spa-wellness' },
    { name: 'Hair Salon', icon: 'scissors', slug: 'hair-salon' },
    { name: 'Barbershop', icon: 'cut', slug: 'barbershop' },
    { name: 'Gym & Fitness', icon: 'dumbbell', slug: 'gym-fitness' },
    { name: 'Dental Clinic', icon: 'tooth', slug: 'dental-clinic' },
  ];

  const createdCategories = [];
  for (const cat of categories) {
    // Upsert to be safe, though deleteMany ran above
    const c = await prisma.category.upsert({
      where: { name: cat.name },
      update: {},
      create: cat,
    });
    createdCategories.push(c);
  }
  console.log(`✅ Seeded ${createdCategories.length} categories`);

  // 3. Create Users
  const passwordHash = await bcrypt.hash('password123', 10);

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
      mobile: '+2019987654321',
      verified: true,
      profileComplete: true,
    },
  });
  console.log('✅ Seeded users');

  // 4. Create Business: Luxe Spa & Wellness
  const spa = await prisma.business.create({
    data: {
      name: 'Luxe Spa & Wellness',
      email: 'spa@bookly.com',
      description: 'Premium spa services with multiple branches.',
      approved: true,
      openingHours: {
        mon: { start: '09:00', end: '21:00' },
        tue: { start: '09:00', end: '21:00' },
        wed: { start: '09:00', end: '21:00' },
        thu: { start: '09:00', end: '21:00' },
        fri: { start: '09:00', end: '21:00' },
        sat: { start: '10:00', end: '20:00' },
        sun: null, // Closed
      },
      location: {
        address: '123 Main St, KUL, Egypt',
        coordinates: { lat: 30.0444, lng: 31.2357 },
      },
      socialLinks: {
        create: [
          { platform: 'facebook', url: 'https://facebook.com/luxespa' },
          { platform: 'instagram', url: 'https://instagram.com/luxespa' },
          { platform: 'website', url: 'https://luxespa.com' },
        ],
      },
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
          calendarSettings: { view: 'week', start: '09:00' },
          brandingSettings: { primaryColor: '#4A90D9' },
        },
      },
    },
  });

  // Link Admin to Business (The requested credentials)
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
      color: '#FFCC00',
      business: { connect: { id: spa.id } },
      categories: { connect: { id: createdCategories[0].id } },
      location: 'See branch details',
    },
  });

  const facialService = await prisma.service.create({
    data: {
      name: 'Deep Cleansing Facial',
      description: 'Rejuvenating facial treatment',
      duration: 45,
      price: 100,
      color: '#00CCFF',
      business: { connect: { id: spa.id } },
      categories: { connect: { id: createdCategories[0].id } },
      location: 'See branch details',
    },
  });

  // ---------------------------------------------------------
  // BRANCH 1: Downtown (Static Staff, Fixed Asset)
  // ---------------------------------------------------------
  const downtownBranch = await prisma.branch.create({
    data: {
      name: 'Downtown Branch',
      address: '123 Main St, Downtown',
      mobile: '+201000000001',
      latitude: 30.0444,
      longitude: 31.2357,
      business: { connect: { id: spa.id } },
    },
  });

  // Static Staff 1: Sarah (30 min slots)
  const staffSarah = await prisma.resource.create({
    data: {
      name: 'Sarah Jones',
      type: 'STAFF',
      title: 'Senior Therapist',
      color: '#FF5733',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 30,
      slotDuration: 30, // Fixed duration preference
      services: {
        connect: [{ id: massageService.id }, { id: facialService.id }],
      },
      isActive: true,
    },
  });

  // Static Staff 2: Mike (60 min slots)
  const staffMike = await prisma.resource.create({
    data: {
      name: 'Mike Smith',
      type: 'STAFF',
      title: 'Massage Expert',
      color: '#33FF57',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 60,
      slotDuration: 60,
      services: { connect: [{ id: massageService.id }] },
      isActive: true,
    },
  });

  // Fixed Asset 1: Room A (Assigned room)
  const roomA = await prisma.resource.create({
    data: {
      name: 'Room A',
      type: 'ASSET',
      description: 'Quiet massage room',
      color: '#3357FF',
      branch: { connect: { id: downtownBranch.id } },
      services: { connect: [{ id: massageService.id }] },
      isActive: true, // Asset active
    },
  });

  // ---------------------------------------------------------
  // BRANCH 2: Zamalek (Dynamic Staff, Varied Assets)
  // ---------------------------------------------------------
  const zamalekBranch = await prisma.branch.create({
    data: {
      name: 'Zamalek Branch',
      address: 'Abu El Feda St, Zamalek',
      mobile: '+201000000002',
      latitude: 30.064,
      longitude: 31.223,
      business: { connect: { id: spa.id } },
    },
  });

  // Dynamic Staff: Emma (Takes service duration)
  const staffEmma = await prisma.resource.create({
    data: {
      name: 'Emma Dynamic',
      type: 'STAFF',
      title: 'Top Stylist',
      color: '#FF33A6',
      branch: { connect: { id: zamalekBranch.id } },
      slotInterval: 15, // Granularity
      slotDuration: null, // Dynamic: null means use service duration
      services: {
        connect: [{ id: massageService.id }, { id: facialService.id }],
      },
      isActive: true,
    },
  });

  // Fixed Asset: VIP Suite
  const vipSuite = await prisma.resource.create({
    data: {
      name: 'VIP Suite',
      type: 'ASSET',
      description: 'Exclusive VIP room',
      color: '#FFD700',
      branch: { connect: { id: zamalekBranch.id } },
      services: {
        connect: [{ id: massageService.id }, { id: facialService.id }],
      },
      isActive: true,
    },
  });

  // Non-Fixed/Shared Asset: General Room
  const generalRoom = await prisma.resource.create({
    data: {
      name: 'General Room',
      type: 'ASSET',
      description: 'Standard treatment room',
      color: '#C0C0C0',
      branch: { connect: { id: zamalekBranch.id } },
      services: { connect: [{ id: massageService.id }] },
      isActive: true,
    },
  });

  console.log('✅ Seeded Branches, Staff, and Assets');

  // ---------------------------------------------------------
  // 5. Schedules & Assignments
  // ---------------------------------------------------------

  // Availability
  // Sarah & Mike: Mon-Fri
  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.create({
      data: {
        resourceId: staffSarah.id,
        dayOfWeek: day,
        startTime: '09:00',
        endTime: '17:00',
      },
    });
    await prisma.schedule.create({
      data: {
        resourceId: staffMike.id,
        dayOfWeek: day,
        startTime: '10:00',
        endTime: '18:00',
      },
    });
  }

  // Emma: Tue-Sat (Late shift)
  for (let day = 2; day <= 6; day++) {
    await prisma.schedule.create({
      data: {
        resourceId: staffEmma.id,
        dayOfWeek: day,
        startTime: '11:00',
        endTime: '20:00',
      },
    });
  }

  // Assignments
  // Sarah -> Room A (Always)
  for (let day = 1; day <= 5; day++) {
    await prisma.resourceAssignment.create({
      data: {
        staffId: staffSarah.id,
        assetId: roomA.id,
        dayOfWeek: day,
        startTime: '09:00',
        endTime: '17:00',
      },
    });
  }

  // Emma -> VIP Suite (Tue only)
  await prisma.resourceAssignment.create({
    data: {
      staffId: staffEmma.id,
      assetId: vipSuite.id,
      dayOfWeek: 2,
      startTime: '11:00',
      endTime: '20:00',
    },
  });

  console.log('✅ Seeded Schedules and Assignments');

  // ---------------------------------------------------------
  // 7. Bookings data for Dashboard
  // ---------------------------------------------------------
  const today = new Date();
  const bookingData = [];

  for (let i = -30; i <= 30; i++) {
    if (i === 0) continue;

    const isPast = i < 0;
    // Status distribution
    let status: any = 'CONFIRMED';
    if (isPast) status = Math.random() > 0.2 ? 'COMPLETED' : 'CANCELLED';
    else status = Math.random() > 0.6 ? 'CONFIRMED' : 'PENDING';

    // Mix branches/staff
    const branch = i % 3 === 0 ? zamalekBranch : downtownBranch;
    const resource =
      i % 3 === 0 ? staffEmma : i % 2 === 0 ? staffSarah : staffMike;
    const user = i % 2 === 0 ? customer1 : customer2;
    const service = massageService;

    // Time
    const date = new Date(today);
    date.setDate(date.getDate() + i);
    date.setHours(12 + (Math.abs(i) % 5), 0, 0, 0);

    bookingData.push({
      startTime: date,
      endTime: new Date(date.getTime() + 60 * 60000), // 1 hour later
      status,
      userId: user.id,
      serviceId: service.id,
      branchId: branch.id,
      resourceId: resource.id,
      notes: `Test Booking ${i}`,
      paymentStatus: isPast ? 'PAID' : 'PENDING',
      paymentMethod: 'card',
      bookedBy: 'client',
    });
  }

  await prisma.booking.createMany({ data: bookingData });
  console.log('✅ Seeded 50+ mixed bookings');

  // 8. Reviews
  await prisma.review.create({
    data: {
      business: { connect: { id: spa.id } },
      user: { connect: { id: customer1.id } },
      service: { connect: { id: massageService.id } },
      rating: 5,
      comment: 'Excellent service!',
    },
  });
  await prisma.review.create({
    data: {
      business: { connect: { id: spa.id } },
      user: { connect: { id: customer2.id } },
      service: { connect: { id: facialService.id } },
      rating: 4,
      comment: 'Good but pricey.',
    },
  });

  // 8b. Create Commissions
  await prisma.commission.create({
    data: {
      staffId: staffSarah.id,
      type: 'PERCENTAGE',
      value: 10,
      scope: 'GLOBAL',
    },
  });

  await prisma.commission.create({
    data: {
      staffId: staffMike.id,
      type: 'FIXED',
      value: 15, // Higher fixed rate
      scope: 'GLOBAL',
    },
  });

  await prisma.commission.create({
    data: {
      staffId: staffEmma.id,
      type: 'PERCENTAGE',
      value: 20,
      scope: 'SERVICE',
      scopeId: facialService.id, // Only for facials
    },
  });
  console.log(
    '✅ Seeded commissions for Sarah (10%), Mike (Fixed 15), Emma (20% on Facials)',
  );

  // 9. Second Business (The Barbershop) - Just for completeness
  const barbershop = await prisma.business.create({
    data: {
      name: 'The Barbershop',
      email: 'barber@bookly.com',
      description: 'Classic cuts.',
      approved: true,
      settings: { create: { bookingPolicies: { autoConfirmation: true } } },
    },
  });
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

  console.log('🌱 Seed completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
