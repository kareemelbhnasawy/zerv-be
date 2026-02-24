import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...');

  // 1. Clean up
  try {
    console.log('Cleaning up existing data...');
    await prisma.review.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.session.deleteMany();
    await prisma.serviceResourceRequirement.deleteMany();
    await prisma.resourceAssignment.deleteMany();
    await prisma.scheduleException.deleteMany();
    await prisma.break.deleteMany();
    await prisma.schedule.deleteMany();
    await prisma.commission.deleteMany();
    await prisma.resource.deleteMany();
    await prisma.service.deleteMany();
    await prisma.branch.deleteMany();
    await prisma.businessSettings.deleteMany();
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
      resourceRequirements: {
        create: [{ subType: 'ROOM', quantity: 1 }],
      },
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
      resourceRequirements: {
        create: [{ subType: 'ROOM', quantity: 1 }],
      },
    },
  });

  // Service requiring EQUIPMENT (Massage Table)
  const hotStoneService = await prisma.service.create({
    data: {
      name: 'Hot Stone Massage',
      description: 'Therapeutic hot stone massage requiring specialized table',
      duration: 75,
      price: 200,
      color: '#FF6B6B',
      business: { connect: { id: spa.id } },
      categories: { connect: { id: createdCategories[0].id } },
      location: 'See branch details',
      resourceRequirements: {
        create: [
          { subType: 'ROOM', quantity: 1 },
          { subType: 'EQUIPMENT', quantity: 1 },
        ],
      },
    },
  });

  // Service with NO resource requirements (Consultation)
  const consultationService = await prisma.service.create({
    data: {
      name: 'Wellness Consultation',
      description: 'Free consultation to discuss your wellness needs',
      duration: 30,
      price: 0,
      color: '#9B59B6',
      business: { connect: { id: spa.id } },
      categories: { connect: { id: createdCategories[0].id } },
      location: 'See branch details',
      // No resourceRequirements - can be done anywhere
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
        connect: [
          { id: massageService.id },
          { id: facialService.id },
          { id: hotStoneService.id },
          { id: consultationService.id },
        ],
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
      services: { connect: [{ id: massageService.id }, { id: hotStoneService.id }] },
      isActive: true,
    },
  });

  // Fixed Asset 1: Room A (Assigned room)
  const roomA = await prisma.resource.create({
    data: {
      name: 'Room A',
      type: 'ASSET',
      subType: 'ROOM',
      description: 'Quiet massage room',
      color: '#3357FF',
      branch: { connect: { id: downtownBranch.id } },
      services: { connect: [{ id: massageService.id }, { id: hotStoneService.id }] },
      isActive: true,
    },
  });

  // EQUIPMENT Asset: Massage Table (Multi-capacity = 2 in room)
  const massageTable1 = await prisma.resource.create({
    data: {
      name: 'Massage Table 1',
      type: 'ASSET',
      subType: 'EQUIPMENT',
      description: 'Professional heated massage table',
      color: '#8B4513',
      branch: { connect: { id: downtownBranch.id } },
      services: { connect: [{ id: hotStoneService.id }] },
      maxConcurrent: 1,
      isActive: true,
    },
  });

  const massageTable2 = await prisma.resource.create({
    data: {
      name: 'Massage Table 2',
      type: 'ASSET',
      subType: 'EQUIPMENT',
      description: 'Professional heated massage table',
      color: '#8B4513',
      branch: { connect: { id: downtownBranch.id } },
      services: { connect: [{ id: hotStoneService.id }] },
      maxConcurrent: 1,
      isActive: true,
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
        connect: [
          { id: massageService.id },
          { id: facialService.id },
          { id: hotStoneService.id },
          { id: consultationService.id },
        ],
      },
      isActive: true,
    },
  });

  // Fixed Asset: VIP Suite
  const vipSuite = await prisma.resource.create({
    data: {
      name: 'VIP Suite',
      type: 'ASSET',
      subType: 'ROOM',
      description: 'Exclusive VIP room',
      color: '#FFD700',
      branch: { connect: { id: zamalekBranch.id } },
      services: {
        connect: [{ id: massageService.id }, { id: facialService.id }, { id: hotStoneService.id }],
      },
      isActive: true,
    },
  });

  // Non-Fixed/Shared Asset: General Room (Multi-capacity - can handle 2 concurrent)
  const generalRoom = await prisma.resource.create({
    data: {
      name: 'General Room',
      type: 'ASSET',
      subType: 'ROOM',
      description: 'Standard treatment room with 2 stations',
      color: '#C0C0C0',
      branch: { connect: { id: zamalekBranch.id } },
      services: { connect: [{ id: massageService.id }, { id: consultationService.id }] },
      maxConcurrent: 2, // Multi-capacity: 2 concurrent bookings
      isActive: true,
    },
  });

  // EQUIPMENT for Zamalek: Hot Stone Kit
  const hotStoneKit = await prisma.resource.create({
    data: {
      name: 'Hot Stone Kit',
      type: 'ASSET',
      subType: 'EQUIPMENT',
      description: 'Professional hot stone heating kit',
      color: '#D35400',
      branch: { connect: { id: zamalekBranch.id } },
      services: { connect: [{ id: hotStoneService.id }] },
      maxConcurrent: 1,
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

  // ---------------------------------------------------------
  // 5b. SPLIT SHIFT EXAMPLE: Staff with Multiple Shifts Per Day
  // ---------------------------------------------------------
  // Create a staff member with split shifts (morning + evening)
  const staffAlex = await prisma.resource.create({
    data: {
      name: 'Alex Split-Shift',
      type: 'STAFF',
      title: 'Part-time Therapist',
      color: '#9932CC',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 30,
      slotDuration: 30,
      services: { connect: [{ id: massageService.id }, { id: consultationService.id }] },
      isActive: true,
    },
  });

  // Alex works SPLIT SHIFTS: Morning 09:00-12:00 AND Evening 17:00-21:00
  for (let day = 1; day <= 5; day++) {
    // Morning shift
    await prisma.schedule.create({
      data: {
        resourceId: staffAlex.id,
        dayOfWeek: day,
        startTime: '09:00',
        endTime: '12:00',
      },
    });
    // Evening shift
    await prisma.schedule.create({
      data: {
        resourceId: staffAlex.id,
        dayOfWeek: day,
        startTime: '17:00',
        endTime: '21:00',
      },
    });
  }
  
  // Alex also has a short break in each shift
  for (let day = 1; day <= 5; day++) {
    await prisma.break.create({
      data: {
        resourceId: staffAlex.id,
        dayOfWeek: day,
        startTime: '10:30',
        endTime: '10:45',
        name: 'Morning Break',
      },
    });
    await prisma.break.create({
      data: {
        resourceId: staffAlex.id,
        dayOfWeek: day,
        startTime: '19:00',
        endTime: '19:15',
        name: 'Evening Break',
      },
    });
  }

  console.log('✅ Seeded Alex with SPLIT SHIFTS (9am-12pm + 5pm-9pm)');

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
  // 6. Branch Schedules (Operating Hours)
  // ---------------------------------------------------------
  // Downtown Branch: Mon-Fri 09:00-21:00, Sat 10:00-20:00
  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.create({
      data: {
        branchId: downtownBranch.id,
        dayOfWeek: day,
        startTime: '09:00',
        endTime: '21:00',
      },
    });
  }
  await prisma.schedule.create({
    data: {
      branchId: downtownBranch.id,
      dayOfWeek: 6, // Saturday
      startTime: '10:00',
      endTime: '20:00',
    },
  });

  // Zamalek Branch: Mon-Sat 10:00-22:00
  for (let day = 1; day <= 6; day++) {
    await prisma.schedule.create({
      data: {
        branchId: zamalekBranch.id,
        dayOfWeek: day,
        startTime: '10:00',
        endTime: '22:00',
      },
    });
  }

  console.log('✅ Seeded Branch Schedules');

  // ---------------------------------------------------------
  // 6b. Breaks (Lunch breaks for staff)
  // ---------------------------------------------------------
  // Sarah: Lunch 12:00-12:30
  for (let day = 1; day <= 5; day++) {
    await prisma.break.create({
      data: {
        resourceId: staffSarah.id,
        dayOfWeek: day,
        startTime: '12:00',
        endTime: '12:30',
        name: 'Lunch Break',
      },
    });
  }

  // Mike: Lunch 13:00-14:00
  for (let day = 1; day <= 5; day++) {
    await prisma.break.create({
      data: {
        resourceId: staffMike.id,
        dayOfWeek: day,
        startTime: '13:00',
        endTime: '14:00',
        name: 'Lunch Break',
      },
    });
  }

  // Emma: Late lunch 15:00-15:30
  for (let day = 2; day <= 6; day++) {
    await prisma.break.create({
      data: {
        resourceId: staffEmma.id,
        dayOfWeek: day,
        startTime: '15:00',
        endTime: '15:30',
        name: 'Late Lunch',
      },
    });
  }

  console.log('✅ Seeded Breaks for staff');

  // ---------------------------------------------------------
  // 6c. Schedule Exceptions (Holidays/Special Days)
  // ---------------------------------------------------------
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);

  // Sarah takes day off next week
  await prisma.scheduleException.create({
    data: {
      resourceId: staffSarah.id,
      date: nextWeek,
      isAvailable: false,
      reason: 'Personal Day Off',
    },
  });

  // Emma has special extended hours in 2 weeks
  const twoWeeksFromNow = new Date();
  twoWeeksFromNow.setDate(twoWeeksFromNow.getDate() + 14);

  await prisma.scheduleException.create({
    data: {
      resourceId: staffEmma.id,
      date: twoWeeksFromNow,
      isAvailable: true,
      startTime: '09:00',
      endTime: '22:00',
      reason: 'Special Event - Extended Hours',
    },
  });

  console.log('✅ Seeded Schedule Exceptions');

  // ---------------------------------------------------------
  // 7. Bookings data for Dashboard (with assetId for capacity tracking)
  // ---------------------------------------------------------
  const today = new Date();
  
  // Create specific bookings with assetId to test capacity-aware booking
  // First, create a few explicit bookings with asset assignments
  const explicitBookings = [];
  
  // Booking 1: Sarah + Room A (yesterday, completed)
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(10, 0, 0, 0);
  
  explicitBookings.push({
    startTime: yesterday,
    endTime: new Date(yesterday.getTime() + 60 * 60000),
    status: 'COMPLETED',
    userId: customer1.id,
    serviceId: massageService.id,
    branchId: downtownBranch.id,
    resourceId: staffSarah.id,
    assetId: roomA.id,
    notes: 'Test booking with Room A asset',
    paymentStatus: 'PAID',
    paymentMethod: 'card',
    bookedBy: 'client',
  });
  
  // Booking 2: Hot Stone with Equipment (tomorrow)
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(14, 0, 0, 0);
  
  explicitBookings.push({
    startTime: tomorrow,
    endTime: new Date(tomorrow.getTime() + 75 * 60000), // 75 min for hot stone
    status: 'CONFIRMED',
    userId: customer2.id,
    serviceId: hotStoneService.id,
    branchId: downtownBranch.id,
    resourceId: staffMike.id,
    assetId: roomA.id, // Uses Room A
    notes: 'Hot Stone Massage - Room A + Table 1',
    paymentStatus: 'UNPAID',
    paymentMethod: 'card',
    bookedBy: 'client',
  });
  
  // Booking 3: Emma + VIP Suite (tomorrow same time - different branch)
  explicitBookings.push({
    startTime: tomorrow,
    endTime: new Date(tomorrow.getTime() + 60 * 60000),
    status: 'CONFIRMED',
    userId: customer1.id,
    serviceId: massageService.id,
    branchId: zamalekBranch.id,
    resourceId: staffEmma.id,
    assetId: vipSuite.id,
    notes: 'VIP Suite booking',
    paymentStatus: 'UNPAID',
    paymentMethod: 'cash',
    bookedBy: 'client',
  });
  
  // Booking 4: General Room (multi-capacity test) - first slot
  const dayAfterTomorrow = new Date(today);
  dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2);
  dayAfterTomorrow.setHours(11, 0, 0, 0);
  
  explicitBookings.push({
    startTime: dayAfterTomorrow,
    endTime: new Date(dayAfterTomorrow.getTime() + 60 * 60000),
    status: 'CONFIRMED',
    userId: customer1.id,
    serviceId: massageService.id,
    branchId: zamalekBranch.id,
    resourceId: staffEmma.id,
    assetId: generalRoom.id,
    notes: 'General Room - slot 1 of 2',
    paymentStatus: 'UNPAID',
    paymentMethod: 'card',
    bookedBy: 'client',
  });
  
  // Booking 5: Consultation (no asset required)
  explicitBookings.push({
    startTime: new Date(dayAfterTomorrow.getTime() + 2 * 60 * 60000),
    endTime: new Date(dayAfterTomorrow.getTime() + 2.5 * 60 * 60000),
    status: 'CONFIRMED',
    userId: customer2.id,
    serviceId: consultationService.id,
    branchId: downtownBranch.id,
    resourceId: staffSarah.id,
    assetId: null, // No asset needed for consultation
    notes: 'Free consultation - no room required',
    paymentStatus: 'PAID',
    paymentMethod: 'cash',
    bookedBy: 'client',
  });
  
  await prisma.booking.createMany({ data: explicitBookings });
  console.log('✅ Seeded 5 explicit bookings with assetId assignments');

  // Additional random bookings for dashboard variety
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
    
    // Assign asset based on branch
    const asset = i % 3 === 0 ? vipSuite : roomA;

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
      assetId: asset.id, // Include asset assignment
      notes: `Test Booking ${i}`,
      paymentStatus: isPast ? 'PAID' : 'UNPAID',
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

  // 9. Second Business (The Barbershop) - Complete with EQUIPMENT assets
  const barbershop = await prisma.business.create({
    data: {
      name: 'The Barbershop',
      email: 'barber@bookly.com',
      description: 'Classic cuts and modern styles.',
      approved: true,
      openingHours: {
        mon: { start: '08:00', end: '20:00' },
        tue: { start: '08:00', end: '20:00' },
        wed: { start: '08:00', end: '20:00' },
        thu: { start: '08:00', end: '20:00' },
        fri: { start: '08:00', end: '20:00' },
        sat: { start: '09:00', end: '18:00' },
        sun: { start: '10:00', end: '16:00' },
      },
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

  // Barbershop Services
  const haircutService = await prisma.service.create({
    data: {
      name: 'Classic Haircut',
      description: 'Traditional haircut with scissors and clippers',
      duration: 30,
      price: 25,
      color: '#2C3E50',
      business: { connect: { id: barbershop.id } },
      categories: { connect: { id: createdCategories[2].id } }, // Barbershop category
      location: 'Main floor',
      resourceRequirements: {
        create: [{ subType: 'EQUIPMENT', quantity: 1 }], // Requires Barber Chair
      },
    },
  });

  const beardTrimService = await prisma.service.create({
    data: {
      name: 'Beard Trim & Shape',
      description: 'Professional beard grooming',
      duration: 20,
      price: 15,
      color: '#8E44AD',
      business: { connect: { id: barbershop.id } },
      categories: { connect: { id: createdCategories[2].id } },
      location: 'Main floor',
      resourceRequirements: {
        create: [{ subType: 'EQUIPMENT', quantity: 1 }],
      },
    },
  });

  const fullServicePackage = await prisma.service.create({
    data: {
      name: 'Full Service Package',
      description: 'Haircut + Beard Trim + Hot Towel Treatment',
      duration: 60,
      price: 50,
      color: '#E74C3C',
      business: { connect: { id: barbershop.id } },
      categories: { connect: { id: createdCategories[2].id } },
      location: 'VIP area',
      resourceRequirements: {
        create: [
          { subType: 'ROOM', quantity: 1 }, // VIP Room
          { subType: 'EQUIPMENT', quantity: 1 }, // Barber Chair
        ],
      },
    },
  });

  // Consultation - No equipment needed
  const barberConsultation = await prisma.service.create({
    data: {
      name: 'Style Consultation',
      description: 'Free consultation for new clients',
      duration: 15,
      price: 0,
      color: '#27AE60',
      business: { connect: { id: barbershop.id } },
      categories: { connect: { id: createdCategories[2].id } },
      location: 'Reception',
      // No resourceRequirements
    },
  });

  // Barbershop Branch
  const barberMainBranch = await prisma.branch.create({
    data: {
      name: 'Main Street Barbershop',
      address: '456 Main Street',
      mobile: '+201111111111',
      latitude: 30.05,
      longitude: 31.24,
      business: { connect: { id: barbershop.id } },
    },
  });

  // Barbershop Staff
  const barberJohn = await prisma.resource.create({
    data: {
      name: 'John The Barber',
      type: 'STAFF',
      title: 'Master Barber',
      color: '#1ABC9C',
      branch: { connect: { id: barberMainBranch.id } },
      slotInterval: 15,
      slotDuration: null, // Uses service duration
      services: {
        connect: [
          { id: haircutService.id },
          { id: beardTrimService.id },
          { id: fullServicePackage.id },
          { id: barberConsultation.id },
        ],
      },
      isActive: true,
    },
  });

  const barberTom = await prisma.resource.create({
    data: {
      name: 'Tom Senior',
      type: 'STAFF',
      title: 'Senior Barber',
      color: '#3498DB',
      branch: { connect: { id: barberMainBranch.id } },
      slotInterval: 30,
      slotDuration: 30,
      services: {
        connect: [
          { id: haircutService.id },
          { id: beardTrimService.id },
        ],
      },
      isActive: true,
    },
  });

  // Barbershop EQUIPMENT Assets: Barber Chairs
  const barberChair1 = await prisma.resource.create({
    data: {
      name: 'Barber Chair 1',
      type: 'ASSET',
      subType: 'EQUIPMENT',
      description: 'Classic hydraulic barber chair',
      color: '#2ECC71',
      branch: { connect: { id: barberMainBranch.id } },
      services: {
        connect: [
          { id: haircutService.id },
          { id: beardTrimService.id },
          { id: fullServicePackage.id },
        ],
      },
      maxConcurrent: 1,
      isActive: true,
    },
  });

  const barberChair2 = await prisma.resource.create({
    data: {
      name: 'Barber Chair 2',
      type: 'ASSET',
      subType: 'EQUIPMENT',
      description: 'Classic hydraulic barber chair',
      color: '#2ECC71',
      branch: { connect: { id: barberMainBranch.id } },
      services: {
        connect: [
          { id: haircutService.id },
          { id: beardTrimService.id },
          { id: fullServicePackage.id },
        ],
      },
      maxConcurrent: 1,
      isActive: true,
    },
  });

  const barberChair3 = await prisma.resource.create({
    data: {
      name: 'Barber Chair 3 (Shared)',
      type: 'ASSET',
      subType: 'EQUIPMENT',
      description: 'Shared chair for walk-ins',
      color: '#F39C12',
      branch: { connect: { id: barberMainBranch.id } },
      services: {
        connect: [{ id: haircutService.id }],
      },
      maxConcurrent: 1,
      isActive: true,
    },
  });

  // Barbershop ROOM Asset: VIP Room
  const vipRoom = await prisma.resource.create({
    data: {
      name: 'VIP Room',
      type: 'ASSET',
      subType: 'ROOM',
      description: 'Private VIP room for premium services',
      color: '#9B59B6',
      branch: { connect: { id: barberMainBranch.id } },
      services: { connect: [{ id: fullServicePackage.id }] },
      maxConcurrent: 1,
      isActive: true,
    },
  });

  // Barbershop Staff Schedules
  for (let day = 1; day <= 6; day++) {
    await prisma.schedule.create({
      data: {
        resourceId: barberJohn.id,
        dayOfWeek: day,
        startTime: '08:00',
        endTime: '18:00',
      },
    });
    if (day <= 5) {
      await prisma.schedule.create({
        data: {
          resourceId: barberTom.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '17:00',
        },
      });
    }
  }

  // Barbershop Branch Schedule
  for (let day = 1; day <= 6; day++) {
    await prisma.schedule.create({
      data: {
        branchId: barberMainBranch.id,
        dayOfWeek: day,
        startTime: day === 6 ? '09:00' : '08:00',
        endTime: day === 6 ? '18:00' : '20:00',
      },
    });
  }
  // Sunday
  await prisma.schedule.create({
    data: {
      branchId: barberMainBranch.id,
      dayOfWeek: 0,
      startTime: '10:00',
      endTime: '16:00',
    },
  });

  // Add Breaks (Lunch) for John
  for (let day = 1; day <= 6; day++) {
    await prisma.break.create({
      data: {
        resourceId: barberJohn.id,
        dayOfWeek: day,
        startTime: '12:00',
        endTime: '13:00',
        name: 'Lunch Break',
      },
    });
  }

  // Schedule Exceptions (Holidays)
  const nextMonth = new Date();
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  nextMonth.setDate(1);

  await prisma.scheduleException.create({
    data: {
      resourceId: barberJohn.id,
      date: nextMonth,
      isAvailable: false,
      reason: 'National Holiday',
    },
  });

  // Special hours exception
  const specialDay = new Date();
  specialDay.setDate(specialDay.getDate() + 14); // 2 weeks from now

  await prisma.scheduleException.create({
    data: {
      resourceId: barberJohn.id,
      date: specialDay,
      isAvailable: true,
      startTime: '10:00',
      endTime: '14:00',
      reason: 'Short day - Special event',
    },
  });

  console.log('✅ Seeded complete Barbershop business with EQUIPMENT assets');
  console.log('   - 4 services (3 with EQUIPMENT requirements, 1 consultation)');
  console.log('   - 2 staff members');
  console.log('   - 3 Barber Chairs (EQUIPMENT) + 1 VIP Room');
  console.log('   - Schedules, Breaks, and Schedule Exceptions');

  // ---------------------------------------------------------
  // 10. Barbershop Bookings with EQUIPMENT assets
  // ---------------------------------------------------------
  const barberBookings = [];

  // Booking: John + Chair 1 (today)
  const todayBarber = new Date();
  todayBarber.setHours(10, 0, 0, 0);

  barberBookings.push({
    startTime: todayBarber,
    endTime: new Date(todayBarber.getTime() + 30 * 60000),
    status: 'CONFIRMED',
    userId: customer1.id,
    serviceId: haircutService.id,
    branchId: barberMainBranch.id,
    resourceId: barberJohn.id,
    assetId: barberChair1.id,
    notes: 'Haircut with John - Chair 1',
    paymentStatus: 'UNPAID',
    paymentMethod: 'cash',
    bookedBy: 'client',
  });

  // Booking: Tom + Chair 2 (same time - testing multiple chairs)
  barberBookings.push({
    startTime: todayBarber,
    endTime: new Date(todayBarber.getTime() + 30 * 60000),
    status: 'CONFIRMED',
    userId: customer2.id,
    serviceId: haircutService.id,
    branchId: barberMainBranch.id,
    resourceId: barberTom.id,
    assetId: barberChair2.id,
    notes: 'Haircut with Tom - Chair 2',
    paymentStatus: 'UNPAID',
    paymentMethod: 'card',
    bookedBy: 'client',
  });

  // Booking: Full Service Package (needs ROOM + EQUIPMENT)
  const tomorrowBarber = new Date();
  tomorrowBarber.setDate(tomorrowBarber.getDate() + 1);
  tomorrowBarber.setHours(14, 0, 0, 0);

  barberBookings.push({
    startTime: tomorrowBarber,
    endTime: new Date(tomorrowBarber.getTime() + 60 * 60000),
    status: 'CONFIRMED',
    userId: customer1.id,
    serviceId: fullServicePackage.id,
    branchId: barberMainBranch.id,
    resourceId: barberJohn.id,
    assetId: vipRoom.id, // VIP Room for full service
    notes: 'Full Service Package - VIP Room',
    paymentStatus: 'UNPAID',
    paymentMethod: 'card',
    bookedBy: 'client',
  });

  // Booking: Style Consultation (no equipment)
  barberBookings.push({
    startTime: new Date(tomorrowBarber.getTime() + 2 * 60 * 60000),
    endTime: new Date(tomorrowBarber.getTime() + 2.25 * 60 * 60000),
    status: 'CONFIRMED',
    userId: customer2.id,
    serviceId: barberConsultation.id,
    branchId: barberMainBranch.id,
    resourceId: barberJohn.id,
    assetId: null, // No equipment needed
    notes: 'Free style consultation',
    paymentStatus: 'PAID',
    paymentMethod: 'cash',
    bookedBy: 'client',
  });

  // Booking: Chair 3 (shared chair)
  barberBookings.push({
    startTime: new Date(todayBarber.getTime() + 60 * 60000),
    endTime: new Date(todayBarber.getTime() + 90 * 60000),
    status: 'CONFIRMED',
    userId: customer1.id,
    serviceId: haircutService.id,
    branchId: barberMainBranch.id,
    resourceId: barberTom.id,
    assetId: barberChair3.id,
    notes: 'Haircut - Shared Chair 3',
    paymentStatus: 'UNPAID',
    paymentMethod: 'cash',
    bookedBy: 'client',
  });

  await prisma.booking.createMany({ data: barberBookings });
  console.log('✅ Seeded 5 Barbershop bookings with EQUIPMENT assets');

  // ---------------------------------------------------------
  // 11. Third Business: FitLife Gym (STATIC mode - Classes/Sessions)
  // ---------------------------------------------------------
  const gym = await prisma.business.create({
    data: {
      name: 'FitLife Gym & Fitness',
      email: 'gym@bookly.com',
      description: 'Modern gym with group fitness classes',
      approved: true,
      openingHours: {
        mon: { start: '06:00', end: '22:00' },
        tue: { start: '06:00', end: '22:00' },
        wed: { start: '06:00', end: '22:00' },
        thu: { start: '06:00', end: '22:00' },
        fri: { start: '06:00', end: '22:00' },
        sat: { start: '08:00', end: '20:00' },
        sun: { start: '08:00', end: '18:00' },
      },
      settings: { create: { bookingPolicies: { autoConfirmation: true } } },
    },
  });

  await prisma.admin.create({
    data: {
      name: 'Gym Manager',
      email: 'gym-admin@bookly.com',
      password: passwordHash,
      business: { connect: { id: gym.id } },
      isOwner: true,
      verified: true,
    },
  });

  // Gym Services
  const zumbaService = await prisma.service.create({
    data: {
      name: 'Zumba Class',
      description: 'High-energy dance fitness class',
      duration: 60,
      price: 15,
      color: '#FF1493',
      business: { connect: { id: gym.id } },
      categories: { connect: { id: createdCategories[3].id } }, // Gym & Fitness
      location: 'Studio A',
      resourceRequirements: {
        create: [{ subType: 'ROOM', quantity: 1 }],
      },
    },
  });

  const yogaService = await prisma.service.create({
    data: {
      name: 'Yoga Session',
      description: 'Relaxing yoga for all levels',
      duration: 75,
      price: 20,
      color: '#00CED1',
      business: { connect: { id: gym.id } },
      categories: { connect: { id: createdCategories[3].id } },
      location: 'Studio B',
      resourceRequirements: {
        create: [{ subType: 'ROOM', quantity: 1 }],
      },
    },
  });

  const spinService = await prisma.service.create({
    data: {
      name: 'Spin Class',
      description: 'Indoor cycling workout',
      duration: 45,
      price: 18,
      color: '#FF4500',
      business: { connect: { id: gym.id } },
      categories: { connect: { id: createdCategories[3].id } },
      location: 'Spin Studio',
      resourceRequirements: {
        create: [{ subType: 'ROOM', quantity: 1 }],
      },
    },
  });

  // Gym Branch
  const gymBranch = await prisma.branch.create({
    data: {
      name: 'FitLife Downtown',
      address: '789 Fitness Ave',
      mobile: '+201222222222',
      latitude: 30.06,
      longitude: 31.25,
      business: { connect: { id: gym.id } },
    },
  });

  // STATIC MODE: Studio A (for Zumba classes - pre-defined sessions)
  const studioA = await prisma.resource.create({
    data: {
      name: 'Studio A',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'STATIC', // ← STATIC MODE
      description: 'Large fitness studio for group classes',
      color: '#FF1493',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: zumbaService.id }] },
      maxConcurrent: 25, // Max 25 people per class
      isActive: true,
    },
  });

  // STATIC MODE: Studio B (for Yoga - pre-defined sessions)
  const studioB = await prisma.resource.create({
    data: {
      name: 'Studio B',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'STATIC', // ← STATIC MODE
      description: 'Quiet studio for yoga and meditation',
      color: '#00CED1',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: yogaService.id }] },
      maxConcurrent: 15, // Max 15 people
      isActive: true,
    },
  });

  // DYNAMIC MODE: Spin Studio (flexible booking - each bike can be booked)
  const spinStudio = await prisma.resource.create({
    data: {
      name: 'Spin Studio',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC', // ← DYNAMIC MODE (regular booking)
      description: 'Indoor cycling room with 20 bikes',
      color: '#FF4500',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: spinService.id }] },
      maxConcurrent: 20, // 20 bikes
      slotInterval: 45,
      slotDuration: 45,
      isActive: true,
    },
  });

  // Gym Instructor (STATIC mode - teaches at specific class times)
  const instructorMaria = await prisma.resource.create({
    data: {
      name: 'Maria Instructor',
      type: 'STAFF',
      bookingMode: 'STATIC', // ← STATIC: Only available for her scheduled classes
      title: 'Fitness Instructor',
      color: '#FF69B4',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: zumbaService.id }, { id: yogaService.id }] },
      isActive: true,
    },
  });

  // Create SESSIONS for STATIC mode resources
  // Zumba Class Sessions (Studio A)
  // Monday & Wednesday 9am Zumba
  await prisma.session.create({
    data: {
      name: 'Morning Zumba',
      description: 'Start your day with energy!',
      dayOfWeek: 1, // Monday (recurring)
      startTime: '09:00',
      endTime: '10:00',
      maxParticipants: 25,
      resourceId: studioA.id,
      serviceId: zumbaService.id,
      price: 15,
      isActive: true,
    },
  });
  await prisma.session.create({
    data: {
      name: 'Morning Zumba',
      description: 'Start your day with energy!',
      dayOfWeek: 3, // Wednesday (recurring)
      startTime: '09:00',
      endTime: '10:00',
      maxParticipants: 25,
      resourceId: studioA.id,
      serviceId: zumbaService.id,
      price: 15,
      isActive: true,
    },
  });

  // Evening Zumba (Tuesday & Thursday)
  await prisma.session.create({
    data: {
      name: 'Evening Zumba Party',
      description: 'Dance away the stress!',
      dayOfWeek: 2, // Tuesday
      startTime: '18:00',
      endTime: '19:00',
      maxParticipants: 25,
      resourceId: studioA.id,
      serviceId: zumbaService.id,
      price: 15,
      isActive: true,
    },
  });
  await prisma.session.create({
    data: {
      name: 'Evening Zumba Party',
      dayOfWeek: 4, // Thursday
      startTime: '18:00',
      endTime: '19:00',
      maxParticipants: 25,
      resourceId: studioA.id,
      serviceId: zumbaService.id,
      price: 15,
      isActive: true,
    },
  });

  // Yoga Sessions (Studio B)
  await prisma.session.create({
    data: {
      name: 'Sunrise Yoga',
      description: 'Peaceful morning yoga',
      dayOfWeek: 2, // Tuesday
      startTime: '07:00',
      endTime: '08:15',
      maxParticipants: 15,
      resourceId: studioB.id,
      serviceId: yogaService.id,
      price: 20,
      isActive: true,
    },
  });
  await prisma.session.create({
    data: {
      name: 'Sunset Yoga',
      description: 'Unwind after work',
      dayOfWeek: 4, // Thursday
      startTime: '19:00',
      endTime: '20:15',
      maxParticipants: 15,
      resourceId: studioB.id,
      serviceId: yogaService.id,
      price: 20,
      isActive: true,
    },
  });

  console.log('✅ Seeded FitLife Gym with STATIC mode classes');
  console.log('   - Studio A (STATIC): Zumba classes Mon/Wed 9am, Tue/Thu 6pm');
  console.log('   - Studio B (STATIC): Yoga sessions Tue 7am, Thu 7pm');
  console.log('   - Spin Studio (DYNAMIC): Flexible bike booking');

  // ---------------------------------------------------------
  // 12. Fourth Business: MediCare Clinic (STATIC mode - Doctor Slots)
  // ---------------------------------------------------------
  const clinic = await prisma.business.create({
    data: {
      name: 'MediCare Clinic',
      email: 'clinic@bookly.com',
      description: 'Family healthcare clinic',
      approved: true,
      openingHours: {
        mon: { start: '08:00', end: '18:00' },
        tue: { start: '08:00', end: '18:00' },
        wed: { start: '08:00', end: '18:00' },
        thu: { start: '08:00', end: '18:00' },
        fri: { start: '08:00', end: '16:00' },
        sat: { start: '09:00', end: '14:00' },
        sun: null,
      },
      settings: { create: { bookingPolicies: { autoConfirmation: false } } },
    },
  });

  await prisma.admin.create({
    data: {
      name: 'Clinic Admin',
      email: 'clinic-admin@bookly.com',
      password: passwordHash,
      business: { connect: { id: clinic.id } },
      isOwner: true,
      verified: true,
    },
  });

  // Clinic Services
  const consultationClinic = await prisma.service.create({
    data: {
      name: 'General Consultation',
      description: 'General health checkup',
      duration: 30,
      price: 50,
      color: '#4169E1',
      business: { connect: { id: clinic.id } },
      categories: { connect: { id: createdCategories[4].id } }, // Dental/Medical
      location: 'Consultation Room',
    },
  });

  const followUp = await prisma.service.create({
    data: {
      name: 'Follow-up Visit',
      description: 'Follow-up appointment',
      duration: 15,
      price: 25,
      color: '#32CD32',
      business: { connect: { id: clinic.id } },
      categories: { connect: { id: createdCategories[4].id } },
      location: 'Consultation Room',
    },
  });

  // Clinic Branch
  const clinicBranch = await prisma.branch.create({
    data: {
      name: 'MediCare Main',
      address: '100 Health Street',
      mobile: '+201333333333',
      latitude: 30.07,
      longitude: 31.26,
      business: { connect: { id: clinic.id } },
    },
  });

  // STATIC MODE: Dr. Ahmed (only available during his scheduled slots)
  const drAhmed = await prisma.resource.create({
    data: {
      name: 'Dr. Ahmed Hassan',
      type: 'STAFF',
      bookingMode: 'STATIC', // ← STATIC: Doctor has pre-defined consultation slots
      title: 'General Practitioner',
      color: '#4169E1',
      branch: { connect: { id: clinicBranch.id } },
      services: { connect: [{ id: consultationClinic.id }, { id: followUp.id }] },
      isActive: true,
    },
  });

  // DYNAMIC MODE: Dr. Sara (flexible scheduling within working hours)
  const drSara = await prisma.resource.create({
    data: {
      name: 'Dr. Sara Mohamed',
      type: 'STAFF',
      bookingMode: 'DYNAMIC', // ← DYNAMIC: Regular flexible booking
      title: 'Family Medicine',
      color: '#32CD32',
      branch: { connect: { id: clinicBranch.id } },
      slotInterval: 15,
      slotDuration: null, // Uses service duration
      services: { connect: [{ id: consultationClinic.id }, { id: followUp.id }] },
      isActive: true,
    },
  });

  // Dr. Sara Schedule (DYNAMIC - working hours)
  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.create({
      data: {
        resourceId: drSara.id,
        dayOfWeek: day,
        startTime: '09:00',
        endTime: '17:00',
      },
    });
  }

  // Dr. Ahmed Sessions (STATIC - pre-defined slots)
  // Morning Consultation Slot (Mon-Thu 9am-12pm)
  for (let day = 1; day <= 4; day++) {
    await prisma.session.create({
      data: {
        name: 'Morning Consultations',
        description: 'General consultation slot',
        dayOfWeek: day,
        startTime: '09:00',
        endTime: '12:00',
        maxParticipants: 6, // 6 patients per 3-hour slot (30 min each)
        resourceId: drAhmed.id,
        serviceId: consultationClinic.id,
        price: 50,
        isActive: true,
      },
    });
  }

  // Afternoon Consultation Slot (Mon-Thu 2pm-5pm)
  for (let day = 1; day <= 4; day++) {
    await prisma.session.create({
      data: {
        name: 'Afternoon Consultations',
        description: 'General consultation slot',
        dayOfWeek: day,
        startTime: '14:00',
        endTime: '17:00',
        maxParticipants: 6,
        resourceId: drAhmed.id,
        serviceId: consultationClinic.id,
        price: 50,
        isActive: true,
      },
    });
  }

  // Saturday Morning Only
  await prisma.session.create({
    data: {
      name: 'Saturday Morning Clinic',
      description: 'Weekend consultation',
      dayOfWeek: 6,
      startTime: '09:00',
      endTime: '13:00',
      maxParticipants: 8,
      resourceId: drAhmed.id,
      serviceId: consultationClinic.id,
      price: 60, // Higher weekend rate
      isActive: true,
    },
  });

  console.log('✅ Seeded MediCare Clinic with STATIC/DYNAMIC doctors');
  console.log('   - Dr. Ahmed (STATIC): Pre-defined consultation slots');
  console.log('   - Dr. Sara (DYNAMIC): Flexible booking within hours');

  // ---------------------------------------------------------
  // 13. Fifth Business: PadelZone (DYNAMIC courts)
  // ---------------------------------------------------------
  const padelClub = await prisma.business.create({
    data: {
      name: 'PadelZone Sports Club',
      email: 'padel@bookly.com',
      description: 'Premium padel courts',
      approved: true,
      openingHours: {
        mon: { start: '07:00', end: '23:00' },
        tue: { start: '07:00', end: '23:00' },
        wed: { start: '07:00', end: '23:00' },
        thu: { start: '07:00', end: '23:00' },
        fri: { start: '07:00', end: '23:00' },
        sat: { start: '06:00', end: '24:00' },
        sun: { start: '06:00', end: '22:00' },
      },
      settings: { create: { bookingPolicies: { autoConfirmation: true } } },
    },
  });

  await prisma.admin.create({
    data: {
      name: 'Padel Manager',
      email: 'padel-admin@bookly.com',
      password: passwordHash,
      business: { connect: { id: padelClub.id } },
      isOwner: true,
      verified: true,
    },
  });

  // Padel Service
  const padelService = await prisma.service.create({
    data: {
      name: 'Padel Court Booking',
      description: '90-minute padel court session',
      duration: 90,
      price: 120,
      color: '#00FF7F',
      business: { connect: { id: padelClub.id } },
      categories: { connect: { id: createdCategories[3].id } },
      location: 'Courts area',
      resourceRequirements: {
        create: [{ subType: 'ROOM', quantity: 1 }],
      },
    },
  });

  // Padel Branch
  const padelBranch = await prisma.branch.create({
    data: {
      name: 'PadelZone Main',
      address: '200 Sports Boulevard',
      mobile: '+201444444444',
      latitude: 30.08,
      longitude: 31.27,
      business: { connect: { id: padelClub.id } },
    },
  });

  // DYNAMIC MODE: Padel Courts (flexible booking anytime)
  const court1 = await prisma.resource.create({
    data: {
      name: 'Court 1',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC', // ← DYNAMIC: Book any available slot
      description: 'Indoor padel court',
      color: '#00FF7F',
      branch: { connect: { id: padelBranch.id } },
      services: { connect: [{ id: padelService.id }] },
      maxConcurrent: 1,
      slotInterval: 30,
      slotDuration: 90,
      isActive: true,
    },
  });

  const court2 = await prisma.resource.create({
    data: {
      name: 'Court 2',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC',
      description: 'Indoor padel court',
      color: '#00FF7F',
      branch: { connect: { id: padelBranch.id } },
      services: { connect: [{ id: padelService.id }] },
      maxConcurrent: 1,
      slotInterval: 30,
      slotDuration: 90,
      isActive: true,
    },
  });

  const court3 = await prisma.resource.create({
    data: {
      name: 'Court 3 (Outdoor)',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC',
      description: 'Outdoor padel court with lights',
      color: '#32CD32',
      branch: { connect: { id: padelBranch.id } },
      services: { connect: [{ id: padelService.id }] },
      maxConcurrent: 1,
      slotInterval: 30,
      slotDuration: 90,
      isActive: true,
    },
  });

  // Court Schedules (DYNAMIC - operating hours)
  for (let day = 0; day <= 6; day++) {
    const startTime = day === 0 || day === 6 ? '06:00' : '07:00';
    const endTime = day === 6 ? '24:00' : day === 0 ? '22:00' : '23:00';
    
    for (const court of [court1, court2, court3]) {
      await prisma.schedule.create({
        data: {
          resourceId: court.id,
          dayOfWeek: day,
          startTime,
          endTime,
        },
      });
    }
  }

  console.log('✅ Seeded PadelZone with DYNAMIC courts');
  console.log('   - 3 padel courts (DYNAMIC): Book any 90-min slot');

  console.log('');
  console.log('🎉 SEED COMPLETE - Summary:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('1. Luxe Spa & Wellness (DYNAMIC staff + assets)');
  console.log('2. The Barbershop (DYNAMIC staff + EQUIPMENT)');
  console.log('3. FitLife Gym (STATIC classes + DYNAMIC spin)');
  console.log('4. MediCare Clinic (STATIC doctor slots + DYNAMIC doctor)');
  console.log('5. PadelZone (DYNAMIC courts)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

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
