import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

function createSeedS3Client() {
  const {
    AWS_REGION,
    AWS_ACCESS_KEY_ID,
    AWS_SECRET_ACCESS_KEY,
    AWS_BUCKET_NAME,
  } = process.env;
  if (
    !AWS_REGION ||
    !AWS_ACCESS_KEY_ID ||
    !AWS_SECRET_ACCESS_KEY ||
    !AWS_BUCKET_NAME
  ) {
    return null;
  }

  return new S3Client({
    region: AWS_REGION,
    credentials: {
      accessKeyId: AWS_ACCESS_KEY_ID,
      secretAccessKey: AWS_SECRET_ACCESS_KEY,
    },
  });
}

async function uploadSeedAssetToS3(
  s3: S3Client,
  asset: {
    id: string;
    ownerType: string;
    fileExtension: string;
    mimeType: string;
  },
  body: Buffer,
) {
  const key = `${asset.ownerType}/${asset.id}${asset.fileExtension}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.AWS_BUCKET_NAME!,
      Key: key,
      Body: body,
      ContentType: asset.mimeType,
      CacheControl: 'public, max-age=31536000',
    }),
  );
}

async function downloadBinary(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to download demo media (${response.status}): ${url}`,
    );
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/** Return a Date for today at a specific hour:minute */
function todayAt(hour: number, minute = 0) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** Return a Date offset by `days` from today at a specific hour:minute */
function daysFromNow(days: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  console.log('🌱 Starting seed...');

  // 1. Clean up
  try {
    console.log('Cleaning up existing data...');
    await prisma.review.deleteMany();
    await prisma.booking.deleteMany();
    await prisma.waitlistEntry.deleteMany();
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
    await prisma.assetFile.deleteMany();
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

  const customer3 = await prisma.user.create({
    data: {
      email: 'sara@example.com',
      password: passwordHash,
      firstName: 'Sara',
      lastName: 'Ali',
      mobile: '+201123456789',
      verified: true,
      profileComplete: true,
    },
  });

  const customer4 = await prisma.user.create({
    data: {
      email: 'omar@example.com',
      password: passwordHash,
      firstName: 'Omar',
      lastName: 'Hassan',
      mobile: '+201098765432',
      verified: true,
      profileComplete: true,
    },
  });

  console.log('✅ Seeded 4 users');

  const customers = [customer1, customer2, customer3, customer4];

  // ═══════════════════════════════════════════════════════════════
  // 3.5 CREATE DEMO LOGOS + COVERS (AssetFile records)
  // ═══════════════════════════════════════════════════════════════
  // Demo seed uploads small placeholder image files to S3 for each asset record
  // so signed URLs returned by API resolve to real files.

  const createPhotoDemoAsset = async (fileName: string, url: string) => {
    const body = await downloadBinary(url);
    const asset = await prisma.assetFile.create({
      data: {
        fileName,
        fileExtension: '.jpg',
        mimeType: 'image/jpeg',
        size: body.byteLength,
        ownerType: 'SYSTEM',
      },
    });

    return { asset, body };
  };

  const photoUrls = {
    spaLogo:
      'https://images.pexels.com/photos/6663361/pexels-photo-6663361.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=720&h=720&dpr=1',
    spaCover:
      'https://images.pexels.com/photos/3757942/pexels-photo-3757942.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=600&dpr=1',
    barberLogo:
      'https://images.pexels.com/photos/1813272/pexels-photo-1813272.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=720&h=720&dpr=1',
    barberCover:
      'https://images.pexels.com/photos/769739/pexels-photo-769739.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=600&dpr=1',
    gymLogo:
      'https://images.pexels.com/photos/1552242/pexels-photo-1552242.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=720&h=720&dpr=1',
    gymCover:
      'https://images.pexels.com/photos/2261477/pexels-photo-2261477.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=600&dpr=1',
    clinicLogo:
      'https://images.pexels.com/photos/7580257/pexels-photo-7580257.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=720&h=720&dpr=1',
    clinicCover:
      'https://images.pexels.com/photos/5452268/pexels-photo-5452268.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=600&dpr=1',
    padelLogo:
      'https://images.pexels.com/photos/5745402/pexels-photo-5745402.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=720&h=720&dpr=1',
    padelCover:
      'https://images.pexels.com/photos/8224728/pexels-photo-8224728.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=1600&h=600&dpr=1',
  };

  const spaLogoAsset = await createPhotoDemoAsset(
    'spa-logo.jpg',
    photoUrls.spaLogo,
  );
  const barberLogoAsset = await createPhotoDemoAsset(
    'barber-logo.jpg',
    photoUrls.barberLogo,
  );
  const gymLogoAsset = await createPhotoDemoAsset(
    'gym-logo.jpg',
    photoUrls.gymLogo,
  );
  const clinicLogoAsset = await createPhotoDemoAsset(
    'clinic-logo.jpg',
    photoUrls.clinicLogo,
  );
  const padelLogoAsset = await createPhotoDemoAsset(
    'padel-logo.jpg',
    photoUrls.padelLogo,
  );
  const spaCoverAsset = await createPhotoDemoAsset(
    'spa-cover.jpg',
    photoUrls.spaCover,
  );
  const barberCoverAsset = await createPhotoDemoAsset(
    'barber-cover.jpg',
    photoUrls.barberCover,
  );
  const gymCoverAsset = await createPhotoDemoAsset(
    'gym-cover.jpg',
    photoUrls.gymCover,
  );
  const clinicCoverAsset = await createPhotoDemoAsset(
    'clinic-cover.jpg',
    photoUrls.clinicCover,
  );
  const padelCoverAsset = await createPhotoDemoAsset(
    'padel-cover.jpg',
    photoUrls.padelCover,
  );

  const spaLogo = spaLogoAsset.asset;
  const barberLogo = barberLogoAsset.asset;
  const gymLogo = gymLogoAsset.asset;
  const clinicLogo = clinicLogoAsset.asset;
  const padelLogo = padelLogoAsset.asset;
  const spaCover = spaCoverAsset.asset;
  const barberCover = barberCoverAsset.asset;
  const gymCover = gymCoverAsset.asset;
  const clinicCover = clinicCoverAsset.asset;
  const padelCover = padelCoverAsset.asset;

  const seedS3 = createSeedS3Client();
  const demoAssets = [
    spaLogo,
    barberLogo,
    gymLogo,
    clinicLogo,
    padelLogo,
    spaCover,
    barberCover,
    gymCover,
    clinicCover,
    padelCover,
  ];

  if (!seedS3) {
    console.warn(
      '⚠️ AWS S3 env vars missing; demo media files were not uploaded and signed URLs may 404.',
    );
  } else {
    const demoAssetBodies = new Map<string, Buffer>([
      [spaLogo.id, spaLogoAsset.body],
      [barberLogo.id, barberLogoAsset.body],
      [gymLogo.id, gymLogoAsset.body],
      [clinicLogo.id, clinicLogoAsset.body],
      [padelLogo.id, padelLogoAsset.body],
      [spaCover.id, spaCoverAsset.body],
      [barberCover.id, barberCoverAsset.body],
      [gymCover.id, gymCoverAsset.body],
      [clinicCover.id, clinicCoverAsset.body],
      [padelCover.id, padelCoverAsset.body],
    ]);

    for (const asset of demoAssets) {
      const body = demoAssetBodies.get(asset.id);
      if (!body) {
        throw new Error(`Missing demo media payload for asset ${asset.id}`);
      }
      await uploadSeedAssetToS3(seedS3, asset, body);
    }
    console.log(`✅ Uploaded ${demoAssets.length} demo media files to S3`);
  }

  console.log('✅ Seeded 5 demo business logos + covers');

  // ═══════════════════════════════════════════════════════════════
  // 4. BUSINESS 1: Luxe Spa & Wellness
  //    Settings: cancellation enabled (24h), reschedule enabled (48h)
  //    autoConfirmation: true, bufferTime: 15min, guestCheckout: true
  // ═══════════════════════════════════════════════════════════════
  const spa = await prisma.business.create({
    data: {
      name: 'Luxe Spa & Wellness',
      email: 'spa@bookly.com',
      description: 'Premium spa services with multiple branches.',
      approved: true,
      slug: 'luxe-spa',
      logo: spaLogo.id,
      coverImage: spaCover.id,
      phone: '+20212345678',
      website: 'https://luxespa.com',
      language: 'en',
      openingHours: {
        mon: { start: '09:00', end: '21:00' },
        tue: { start: '09:00', end: '21:00' },
        wed: { start: '09:00', end: '21:00' },
        thu: { start: '09:00', end: '21:00' },
        fri: { start: '09:00', end: '21:00' },
        sat: { start: '10:00', end: '20:00' },
        sun: null,
      },
      location: {
        address: '123 Main St, Downtown, Cairo',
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
            bookingLeadTime: 1,
            maxAdvanceBooking: 60,
            autoConfirmation: true,
            cancellationPolicy: {
              enabled: true,
              hoursBeforeAppointment: 24,
            },
            reschedulePolicy: {
              enabled: true,
              hoursBeforeAppointment: 48,
            },
            noShowPolicy: 'NONE',
          },
          schedulingSettings: {
            defaultSlotDuration: 60,
            bufferTimeBetweenAppointments: 15,
            allowWalkIns: true,
            allowOverbooking: false,
            overbookingPercentage: 0,
          },
          customerSettings: {
            guestCheckout: true,
            requireEmail: true,
            requirePhone: false,
            showCustomerNotesToStaff: true,
          },
          paymentSettings: {
            requirePayment: false,
            acceptedMethods: ['cash', 'card'],
          },
          notificationSettings: {
            emailEnabled: true,
            smsEnabled: false,
            reminderHours: 24,
          },
          calendarSettings: {
            defaultView: 'week',
            timeSlotDuration: 30,
            startOfWeek: 'monday',
            timeFormat: '12h',
            colorScheme: 'vivid',
            showWeekends: true,
            workingHoursStart: '09:00',
            workingHoursEnd: '21:00',
          },
          brandingSettings: {
            primaryColor: '#4A90D9',
            welcomeMessage: 'Welcome to Luxe Spa & Wellness!',
            confirmationMessage:
              'Your appointment is confirmed. We look forward to seeing you!',
            bookingPageTheme: 'light',
          },
        },
      },
    },
  });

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

  // Spa Services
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
      resourceRequirements: { create: [{ subType: 'ROOM', quantity: 1 }] },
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
      resourceRequirements: { create: [{ subType: 'ROOM', quantity: 1 }] },
    },
  });

  const hotStoneService = await prisma.service.create({
    data: {
      name: 'Hot Stone Massage',
      description: 'Therapeutic hot stone massage',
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
    },
  });

  // ── Downtown Branch ──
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

  const staffSarah = await prisma.resource.create({
    data: {
      name: 'Sarah Jones',
      type: 'STAFF',
      title: 'Senior Therapist',
      color: '#FF5733',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 30,
      slotDuration: 30,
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

  const staffMike = await prisma.resource.create({
    data: {
      name: 'Mike Smith',
      type: 'STAFF',
      title: 'Massage Expert',
      color: '#33FF57',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 60,
      slotDuration: 60,
      services: {
        connect: [{ id: massageService.id }, { id: hotStoneService.id }],
      },
      isActive: true,
    },
  });

  const roomA = await prisma.resource.create({
    data: {
      name: 'Room A',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC',
      description: 'Quiet massage room',
      color: '#3357FF',
      branch: { connect: { id: downtownBranch.id } },
      services: {
        connect: [{ id: massageService.id }, { id: hotStoneService.id }],
      },
      isActive: true,
    },
  });

  const roomB = await prisma.resource.create({
    data: {
      name: 'Room B',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC',
      description: 'Facial treatment room',
      color: '#00CCFF',
      branch: { connect: { id: downtownBranch.id } },
      services: {
        connect: [{ id: facialService.id }, { id: consultationService.id }],
      },
      isActive: true,
    },
  });

  const roomCFixed = await prisma.resource.create({
    data: {
      name: 'Room C (Fixed Sessions)',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'STATIC',
      description: 'Fixed-slot treatment room for session-based bookings',
      color: '#7F8C8D',
      branch: { connect: { id: downtownBranch.id } },
      services: {
        connect: [{ id: facialService.id }, { id: consultationService.id }],
      },
      isActive: true,
    },
  });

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

  // ── Zamalek Branch ──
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

  const staffEmma = await prisma.resource.create({
    data: {
      name: 'Emma Dynamic',
      type: 'STAFF',
      title: 'Top Stylist',
      color: '#FF33A6',
      branch: { connect: { id: zamalekBranch.id } },
      slotInterval: 15,
      slotDuration: null,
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

  const staffLily = await prisma.resource.create({
    data: {
      name: 'Lily Wang',
      type: 'STAFF',
      title: 'Facial Specialist',
      color: '#FF9900',
      branch: { connect: { id: zamalekBranch.id } },
      slotInterval: 30,
      slotDuration: 45,
      services: {
        connect: [{ id: facialService.id }, { id: consultationService.id }],
      },
      isActive: true,
    },
  });

  const vipSuite = await prisma.resource.create({
    data: {
      name: 'VIP Suite',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC',
      description: 'Exclusive VIP room',
      color: '#FFD700',
      branch: { connect: { id: zamalekBranch.id } },
      services: {
        connect: [
          { id: massageService.id },
          { id: facialService.id },
          { id: hotStoneService.id },
        ],
      },
      isActive: true,
    },
  });

  const generalRoom = await prisma.resource.create({
    data: {
      name: 'General Room',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC',
      description: 'Standard treatment room with 2 stations',
      color: '#C0C0C0',
      branch: { connect: { id: zamalekBranch.id } },
      services: {
        connect: [{ id: massageService.id }, { id: consultationService.id }],
      },
      maxConcurrent: 2,
      isActive: true,
    },
  });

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

  // Split-shift staff
  const staffAlex = await prisma.resource.create({
    data: {
      name: 'Alex Split-Shift',
      type: 'STAFF',
      title: 'Part-time Therapist',
      color: '#9932CC',
      branch: { connect: { id: downtownBranch.id } },
      slotInterval: 30,
      slotDuration: 30,
      services: {
        connect: [{ id: massageService.id }, { id: consultationService.id }],
      },
      isActive: true,
    },
  });

  // Static staff for Spa session testing
  const staffNina = await prisma.resource.create({
    data: {
      name: 'Nina Static',
      type: 'STAFF',
      bookingMode: 'STATIC',
      title: 'Workshop Instructor',
      color: '#00FA9A',
      branch: { connect: { id: downtownBranch.id } },
      services: {
        connect: [{ id: consultationService.id }],
      },
      isActive: true,
    },
  });

  console.log('✅ Seeded Spa Branches, Staff, and Assets');

  // ── Schedules ──
  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.createMany({
      data: [
        {
          resourceId: staffSarah.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '17:00',
        },
        {
          resourceId: staffMike.id,
          dayOfWeek: day,
          startTime: '10:00',
          endTime: '18:00',
        },
        {
          resourceId: staffAlex.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '12:00',
        },
        {
          resourceId: staffAlex.id,
          dayOfWeek: day,
          startTime: '17:00',
          endTime: '21:00',
        },
        {
          resourceId: staffNina.id,
          dayOfWeek: day,
          startTime: '10:00',
          endTime: '16:00',
        },
      ],
    });
  }
  for (let day = 2; day <= 6; day++) {
    await prisma.schedule.createMany({
      data: [
        {
          resourceId: staffEmma.id,
          dayOfWeek: day,
          startTime: '11:00',
          endTime: '20:00',
        },
        {
          resourceId: staffLily.id,
          dayOfWeek: day,
          startTime: '10:00',
          endTime: '19:00',
        },
      ],
    });
  }

  // Breaks
  for (let day = 1; day <= 5; day++) {
    await prisma.break.createMany({
      data: [
        {
          resourceId: staffSarah.id,
          dayOfWeek: day,
          startTime: '12:00',
          endTime: '12:30',
          name: 'Lunch',
        },
        {
          resourceId: staffMike.id,
          dayOfWeek: day,
          startTime: '13:00',
          endTime: '14:00',
          name: 'Lunch',
        },
        {
          resourceId: staffAlex.id,
          dayOfWeek: day,
          startTime: '10:30',
          endTime: '10:45',
          name: 'Morning Break',
        },
        {
          resourceId: staffAlex.id,
          dayOfWeek: day,
          startTime: '19:00',
          endTime: '19:15',
          name: 'Evening Break',
        },
      ],
    });
  }
  for (let day = 2; day <= 6; day++) {
    await prisma.break.createMany({
      data: [
        {
          resourceId: staffEmma.id,
          dayOfWeek: day,
          startTime: '15:00',
          endTime: '15:30',
          name: 'Late Lunch',
        },
        {
          resourceId: staffLily.id,
          dayOfWeek: day,
          startTime: '14:00',
          endTime: '14:30',
          name: 'Lunch',
        },
      ],
    });
  }

  // Branch schedules
  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.createMany({
      data: [
        {
          branchId: downtownBranch.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '21:00',
        },
        {
          branchId: zamalekBranch.id,
          dayOfWeek: day,
          startTime: '10:00',
          endTime: '22:00',
        },
      ],
    });
  }
  await prisma.schedule.createMany({
    data: [
      {
        branchId: downtownBranch.id,
        dayOfWeek: 6,
        startTime: '10:00',
        endTime: '20:00',
      },
      {
        branchId: zamalekBranch.id,
        dayOfWeek: 6,
        startTime: '10:00',
        endTime: '22:00',
      },
    ],
  });

  // Assignments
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
  await prisma.resourceAssignment.create({
    data: {
      staffId: staffEmma.id,
      assetId: vipSuite.id,
      dayOfWeek: 2,
      startTime: '11:00',
      endTime: '20:00',
    },
  });

  // Schedule exceptions
  const nextWeek = daysFromNow(7, 9);
  await prisma.scheduleException.create({
    data: {
      resourceId: staffSarah.id,
      date: nextWeek,
      isAvailable: false,
      reason: 'Personal Day Off',
    },
  });

  // STATIC room demo sessions (fixed room mode for spa)
  const fixedRoomSlotDate1 = daysFromNow(2, 0);
  const fixedRoomSlotDate2 = daysFromNow(3, 0);
  const fixedRoomSlotDate3 = daysFromNow(5, 0);
  await prisma.session.createMany({
    data: [
      {
        name: 'Room C Fixed Facial Slot',
        description: 'Fixed slot for facial treatment',
        date: fixedRoomSlotDate1,
        startTime: '10:00',
        endTime: '10:45',
        maxParticipants: 1,
        resourceId: roomCFixed.id,
        serviceId: facialService.id,
        isActive: true,
      },
      {
        name: 'Room C Fixed Consultation Slot',
        description: 'Fixed slot for consultations',
        date: fixedRoomSlotDate2,
        startTime: '12:00',
        endTime: '12:30',
        maxParticipants: 1,
        resourceId: roomCFixed.id,
        serviceId: consultationService.id,
        isActive: true,
      },
      {
        name: 'Room C Fixed Facial Slot (Evening)',
        description: 'Fixed evening facial slot',
        date: fixedRoomSlotDate3,
        startTime: '18:00',
        endTime: '18:45',
        maxParticipants: 1,
        resourceId: roomCFixed.id,
        serviceId: facialService.id,
        isActive: true,
      },
    ],
  });

  console.log('✅ Seeded Spa Schedules, Breaks, Assignments');

  // ── Spa Bookings ──
  // Past bookings (COMPLETED/CANCELLED) for dashboard history
  const spaBookingsPast: any[] = [];
  for (let i = -30; i <= -1; i++) {
    const status = Math.random() > 0.15 ? 'COMPLETED' : 'CANCELLED';
    const branch = i % 3 === 0 ? zamalekBranch : downtownBranch;
    const resource =
      i % 4 === 0
        ? staffEmma
        : i % 3 === 0
          ? staffLily
          : i % 2 === 0
            ? staffSarah
            : staffMike;
    const asset =
      i % 4 === 0
        ? vipSuite
        : i % 3 === 0
          ? generalRoom
          : i % 2 === 0
            ? roomA
            : roomB;
    const user = customers[Math.abs(i) % customers.length];
    const service =
      i % 4 === 0
        ? hotStoneService
        : i % 3 === 0
          ? facialService
          : i % 2 === 0
            ? massageService
            : consultationService;

    spaBookingsPast.push({
      startTime: daysFromNow(i, 10 + (Math.abs(i) % 6)),
      endTime: daysFromNow(i, 11 + (Math.abs(i) % 6)),
      status,
      userId: user.id,
      serviceId: service.id,
      branchId: branch.id,
      resourceId: resource.id,
      assetId: asset.id,
      notes: `Past booking ${Math.abs(i)} days ago`,
      paymentStatus: status === 'COMPLETED' ? 'PAID' : 'UNPAID',
      paymentMethod: i % 2 === 0 ? 'card' : 'cash',
      bookedBy: 'client',
    });
  }
  await prisma.booking.createMany({ data: spaBookingsPast });

  // Upcoming bookings: spread across all staff + rooms, covering next 2 weeks
  const spaBookingsUpcoming: any[] = [
    // Sarah – Downtown (Room A) – next 7 days
    {
      startTime: daysFromNow(1, 9),
      endTime: daysFromNow(1, 10),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Sarah - massage',
    },
    {
      startTime: daysFromNow(1, 14),
      endTime: daysFromNow(1, 14, 45),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: facialService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      assetId: roomB.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Sarah - facial',
    },
    {
      startTime: daysFromNow(2, 10),
      endTime: daysFromNow(2, 10, 30),
      status: 'PENDING',
      userId: customer3.id,
      serviceId: consultationService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      assetId: roomB.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Sarah - consultation',
    },
    {
      startTime: daysFromNow(3, 11),
      endTime: daysFromNow(3, 12, 15),
      status: 'CONFIRMED',
      userId: customer4.id,
      serviceId: hotStoneService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Sarah - hot stone',
    },
    {
      startTime: daysFromNow(5, 9, 30),
      endTime: daysFromNow(5, 10, 30),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Sarah upcoming',
    },
    {
      startTime: daysFromNow(7, 13),
      endTime: daysFromNow(7, 13, 45),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: facialService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      assetId: roomB.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Sarah week 2',
    },

    // Mike – Downtown (Room A) – next 7 days
    {
      startTime: daysFromNow(1, 10),
      endTime: daysFromNow(1, 11),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffMike.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Mike - massage',
    },
    {
      startTime: daysFromNow(2, 14),
      endTime: daysFromNow(2, 15, 15),
      status: 'CONFIRMED',
      userId: customer3.id,
      serviceId: hotStoneService.id,
      branchId: downtownBranch.id,
      resourceId: staffMike.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Mike - hot stone',
    },
    {
      startTime: daysFromNow(4, 11),
      endTime: daysFromNow(4, 12),
      status: 'PENDING',
      userId: customer4.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffMike.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Mike pending',
    },
    {
      startTime: daysFromNow(6, 10),
      endTime: daysFromNow(6, 11),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffMike.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Mike week 2',
    },
    {
      startTime: daysFromNow(8, 15),
      endTime: daysFromNow(8, 16, 15),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: hotStoneService.id,
      branchId: downtownBranch.id,
      resourceId: staffMike.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Mike far',
    },

    // Alex – Downtown – split shift slots
    {
      startTime: daysFromNow(1, 17),
      endTime: daysFromNow(1, 17, 30),
      status: 'CONFIRMED',
      userId: customer4.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffAlex.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Alex evening',
    },
    {
      startTime: daysFromNow(3, 9),
      endTime: daysFromNow(3, 9, 30),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: consultationService.id,
      branchId: downtownBranch.id,
      resourceId: staffAlex.id,
      assetId: null,
      paymentStatus: 'PAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Alex morning',
    },
    {
      startTime: daysFromNow(5, 18),
      endTime: daysFromNow(5, 18, 30),
      status: 'PENDING',
      userId: customer3.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffAlex.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Alex evening pending',
    },

    // Emma – Zamalek (VIP Suite + General Room)
    {
      startTime: daysFromNow(1, 11),
      endTime: daysFromNow(1, 12),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: massageService.id,
      branchId: zamalekBranch.id,
      resourceId: staffEmma.id,
      assetId: vipSuite.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Emma VIP massage',
    },
    {
      startTime: daysFromNow(2, 13),
      endTime: daysFromNow(2, 13, 45),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: facialService.id,
      branchId: zamalekBranch.id,
      resourceId: staffEmma.id,
      assetId: generalRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Emma facial',
    },
    {
      startTime: daysFromNow(3, 16),
      endTime: daysFromNow(3, 17, 15),
      status: 'CONFIRMED',
      userId: customer3.id,
      serviceId: hotStoneService.id,
      branchId: zamalekBranch.id,
      resourceId: staffEmma.id,
      assetId: vipSuite.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Emma hot stone',
    },
    {
      startTime: daysFromNow(6, 12),
      endTime: daysFromNow(6, 13),
      status: 'CONFIRMED',
      userId: customer4.id,
      serviceId: massageService.id,
      branchId: zamalekBranch.id,
      resourceId: staffEmma.id,
      assetId: vipSuite.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Emma week 2',
    },
    {
      startTime: daysFromNow(9, 14),
      endTime: daysFromNow(9, 15),
      status: 'PENDING',
      userId: customer1.id,
      serviceId: massageService.id,
      branchId: zamalekBranch.id,
      resourceId: staffEmma.id,
      assetId: generalRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Emma far pending',
    },

    // Lily – Zamalek (General Room)
    {
      startTime: daysFromNow(1, 10),
      endTime: daysFromNow(1, 10, 45),
      status: 'CONFIRMED',
      userId: customer3.id,
      serviceId: facialService.id,
      branchId: zamalekBranch.id,
      resourceId: staffLily.id,
      assetId: generalRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Lily facial',
    },
    {
      startTime: daysFromNow(2, 11),
      endTime: daysFromNow(2, 11, 30),
      status: 'CONFIRMED',
      userId: customer4.id,
      serviceId: consultationService.id,
      branchId: zamalekBranch.id,
      resourceId: staffLily.id,
      assetId: null,
      paymentStatus: 'PAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Lily consult',
    },
    {
      startTime: daysFromNow(4, 15),
      endTime: daysFromNow(4, 15, 45),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: facialService.id,
      branchId: zamalekBranch.id,
      resourceId: staffLily.id,
      assetId: generalRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Lily upcoming',
    },
    {
      startTime: daysFromNow(7, 13, 30),
      endTime: daysFromNow(7, 14, 15),
      status: 'PENDING',
      userId: customer2.id,
      serviceId: facialService.id,
      branchId: zamalekBranch.id,
      resourceId: staffLily.id,
      assetId: generalRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Lily week 2',
    },

    // Today's bookings (for live dashboard view)
    {
      startTime: todayAt(10),
      endTime: todayAt(11),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffSarah.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Today Sarah 10am',
    },
    {
      startTime: todayAt(11),
      endTime: todayAt(12),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: massageService.id,
      branchId: downtownBranch.id,
      resourceId: staffMike.id,
      assetId: roomA.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Today Mike 11am',
    },
    {
      startTime: todayAt(12),
      endTime: todayAt(12, 45),
      status: 'CONFIRMED',
      userId: customer3.id,
      serviceId: facialService.id,
      branchId: zamalekBranch.id,
      resourceId: staffEmma.id,
      assetId: generalRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Today Emma noon',
    },
    {
      startTime: todayAt(14),
      endTime: todayAt(14, 45),
      status: 'CONFIRMED',
      userId: customer4.id,
      serviceId: facialService.id,
      branchId: zamalekBranch.id,
      resourceId: staffLily.id,
      assetId: generalRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Today Lily 2pm',
    },
  ];
  await prisma.booking.createMany({ data: spaBookingsUpcoming });

  console.log(
    `✅ Seeded spa bookings (${spaBookingsPast.length} past + ${spaBookingsUpcoming.length} upcoming)`,
  );

  // ── Commissions ──
  await prisma.commission.createMany({
    data: [
      {
        staffId: staffSarah.id,
        type: 'PERCENTAGE',
        value: 10,
        scope: 'GLOBAL',
      },
      { staffId: staffMike.id, type: 'FIXED', value: 15, scope: 'GLOBAL' },
      {
        staffId: staffEmma.id,
        type: 'PERCENTAGE',
        value: 20,
        scope: 'SERVICE',
        scopeId: facialService.id,
      },
      {
        staffId: staffLily.id,
        type: 'PERCENTAGE',
        value: 15,
        scope: 'SERVICE',
        scopeId: facialService.id,
      },
    ],
  });

  // ── Reviews ──
  // Fetch the IDs of completed bookings for the spa so reviews link to real bookings
  const spaCompletedBookings = await prisma.booking.findMany({
    where: {
      branchId: { in: [downtownBranch.id, zamalekBranch.id] },
      status: 'COMPLETED',
    },
    take: 16,
  });

  const spaReviewData = [
    {
      rating: 5,
      comment:
        'Absolutely incredible! Sarah is amazing, I felt completely rejuvenated.',
    },
    {
      rating: 5,
      comment:
        'The hot stone massage was the best I have ever had. Will definitely be back!',
    },
    {
      rating: 4,
      comment:
        'Great facial treatment, skin feels wonderful. Just a bit pricey.',
    },
    {
      rating: 5,
      comment:
        'Emma is a true professional. The VIP suite is gorgeous, totally worth it.',
    },
    {
      rating: 4,
      comment:
        'Very relaxing atmosphere and friendly staff. Loved the consultation.',
    },
    {
      rating: 3,
      comment:
        'Good massage but had to wait 10 minutes past my appointment time.',
    },
    {
      rating: 5,
      comment:
        "Mike knows exactly what he's doing. Best Swedish massage in Cairo!",
    },
    {
      rating: 4,
      comment:
        'Really nice experience overall. The rooms are clean and well-maintained.',
    },
    {
      rating: 5,
      comment:
        'Lily did a wonderful facial, my skin is glowing! Booking again next week.',
    },
    {
      rating: 4,
      comment: 'Smooth booking process, professional staff, great results.',
    },
    {
      rating: 5,
      comment:
        'The hot stone therapy really helped my back pain. Highly recommended!',
    },
    {
      rating: 3,
      comment:
        'Decent service but the music was too loud for a spa environment.',
    },
    {
      rating: 5,
      comment:
        'Zamalek branch is stunning! The VIP suite experience was unforgettable.',
    },
    {
      rating: 4,
      comment:
        'Alex was very accommodating with my last-minute schedule. Great service.',
    },
    {
      rating: 5,
      comment:
        'Best spa in the city, hands down. Consistent quality across visits.',
    },
    {
      rating: 4,
      comment:
        'Very professional. The consultation helped me understand my skin better.',
    },
  ];

  const servicePool = [
    massageService,
    facialService,
    hotStoneService,
    consultationService,
  ];
  for (
    let i = 0;
    i < Math.min(spaReviewData.length, spaCompletedBookings.length);
    i++
  ) {
    const b = spaCompletedBookings[i];
    await prisma.review.create({
      data: {
        business: { connect: { id: spa.id } },
        user: { connect: { id: b.userId! } },
        service: { connect: { id: b.serviceId! } },
        rating: spaReviewData[i].rating,
        comment: spaReviewData[i].comment,
      },
    });
  }
  // Extra reviews not linked to specific bookings
  for (let i = spaCompletedBookings.length; i < spaReviewData.length; i++) {
    const user = customers[i % customers.length];
    const service = servicePool[i % servicePool.length];
    await prisma.review.create({
      data: {
        business: { connect: { id: spa.id } },
        user: { connect: { id: user.id } },
        service: { connect: { id: service.id } },
        rating: spaReviewData[i].rating,
        comment: spaReviewData[i].comment,
      },
    });
  }

  console.log(`✅ Seeded ${spaReviewData.length} spa reviews`);

  // ═══════════════════════════════════════════════════════════════
  // 5. BUSINESS 2: The Barbershop
  //    Settings: cancellation disabled (must call), autoConfirmation: true
  // ═══════════════════════════════════════════════════════════════
  const barbershop = await prisma.business.create({
    data: {
      name: 'The Barbershop',
      email: 'barber@bookly.com',
      description: 'Classic cuts and modern styles.',
      approved: true,
      slug: 'the-barbershop',
      logo: barberLogo.id,
      coverImage: barberCover.id,
      openingHours: {
        mon: { start: '08:00', end: '20:00' },
        tue: { start: '08:00', end: '20:00' },
        wed: { start: '08:00', end: '20:00' },
        thu: { start: '08:00', end: '20:00' },
        fri: { start: '08:00', end: '20:00' },
        sat: { start: '09:00', end: '18:00' },
        sun: { start: '10:00', end: '16:00' },
      },
      settings: {
        create: {
          bookingPolicies: {
            bookingLeadTime: 0,
            maxAdvanceBooking: 30,
            autoConfirmation: true,
            cancellationPolicy: {
              enabled: false, // ← cancellations disabled: must call
            },
            reschedulePolicy: {
              enabled: true,
              hoursBeforeAppointment: 2,
            },
          },
          schedulingSettings: {
            bufferTimeBetweenAppointments: 5,
            allowWalkIns: true,
            allowOverbooking: false,
          },
          customerSettings: {
            guestCheckout: true,
            requireEmail: false,
            requirePhone: true,
          },
        },
      },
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

  const haircutService = await prisma.service.create({
    data: {
      name: 'Classic Haircut',
      description: 'Traditional haircut with scissors and clippers',
      duration: 30,
      price: 25,
      color: '#2C3E50',
      business: { connect: { id: barbershop.id } },
      categories: { connect: { id: createdCategories[2].id } },
      location: 'Main floor',
      resourceRequirements: { create: [{ subType: 'EQUIPMENT', quantity: 1 }] },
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
      resourceRequirements: { create: [{ subType: 'EQUIPMENT', quantity: 1 }] },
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
          { subType: 'ROOM', quantity: 1 },
          { subType: 'EQUIPMENT', quantity: 1 },
        ],
      },
    },
  });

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
    },
  });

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

  const barberJohn = await prisma.resource.create({
    data: {
      name: 'John The Barber',
      type: 'STAFF',
      title: 'Master Barber',
      color: '#1ABC9C',
      branch: { connect: { id: barberMainBranch.id } },
      slotInterval: 15,
      slotDuration: null,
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
        connect: [{ id: haircutService.id }, { id: beardTrimService.id }],
      },
      isActive: true,
    },
  });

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
      services: { connect: [{ id: haircutService.id }] },
      maxConcurrent: 1,
      isActive: true,
    },
  });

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
    await prisma.schedule.create({
      data: {
        branchId: barberMainBranch.id,
        dayOfWeek: day,
        startTime: day === 6 ? '09:00' : '08:00',
        endTime: day === 6 ? '18:00' : '20:00',
      },
    });
  }
  await prisma.schedule.create({
    data: {
      branchId: barberMainBranch.id,
      dayOfWeek: 0,
      startTime: '10:00',
      endTime: '16:00',
    },
  });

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

  // Barber upcoming bookings
  const barberUpcoming: any[] = [
    {
      startTime: todayAt(9),
      endTime: todayAt(9, 30),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: haircutService.id,
      branchId: barberMainBranch.id,
      resourceId: barberJohn.id,
      assetId: barberChair1.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'John - chair 1 today',
    },
    {
      startTime: todayAt(9),
      endTime: todayAt(9, 30),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: haircutService.id,
      branchId: barberMainBranch.id,
      resourceId: barberTom.id,
      assetId: barberChair2.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'Tom - chair 2 today',
    },
    {
      startTime: todayAt(10),
      endTime: todayAt(10, 30),
      status: 'CONFIRMED',
      userId: customer3.id,
      serviceId: beardTrimService.id,
      branchId: barberMainBranch.id,
      resourceId: barberJohn.id,
      assetId: barberChair1.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'John - beard today',
    },
    {
      startTime: daysFromNow(1, 9),
      endTime: daysFromNow(1, 10),
      status: 'CONFIRMED',
      userId: customer4.id,
      serviceId: fullServicePackage.id,
      branchId: barberMainBranch.id,
      resourceId: barberJohn.id,
      assetId: vipRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'John VIP full',
    },
    {
      startTime: daysFromNow(1, 10),
      endTime: daysFromNow(1, 10, 30),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: haircutService.id,
      branchId: barberMainBranch.id,
      resourceId: barberTom.id,
      assetId: barberChair2.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Tom haircut tomorrow',
    },
    {
      startTime: daysFromNow(2, 9, 30),
      endTime: daysFromNow(2, 10),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: beardTrimService.id,
      branchId: barberMainBranch.id,
      resourceId: barberTom.id,
      assetId: barberChair3.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Tom beard +2',
    },
    {
      startTime: daysFromNow(3, 14),
      endTime: daysFromNow(3, 14, 30),
      status: 'PENDING',
      userId: customer3.id,
      serviceId: haircutService.id,
      branchId: barberMainBranch.id,
      resourceId: barberJohn.id,
      assetId: barberChair1.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'John pending +3',
    },
    {
      startTime: daysFromNow(4, 11),
      endTime: daysFromNow(4, 12),
      status: 'CONFIRMED',
      userId: customer4.id,
      serviceId: fullServicePackage.id,
      branchId: barberMainBranch.id,
      resourceId: barberJohn.id,
      assetId: vipRoom.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: 'John VIP +4',
    },
    {
      startTime: daysFromNow(5, 9),
      endTime: daysFromNow(5, 9, 30),
      status: 'CONFIRMED',
      userId: customer1.id,
      serviceId: haircutService.id,
      branchId: barberMainBranch.id,
      resourceId: barberTom.id,
      assetId: barberChair2.id,
      paymentStatus: 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'Tom +5',
    },
    {
      startTime: daysFromNow(7, 10),
      endTime: daysFromNow(7, 10, 15),
      status: 'CONFIRMED',
      userId: customer2.id,
      serviceId: barberConsultation.id,
      branchId: barberMainBranch.id,
      resourceId: barberJohn.id,
      assetId: null,
      paymentStatus: 'PAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
      notes: 'John consult week 2',
    },
  ];

  // Past barber bookings
  const barberPast: any[] = [];
  for (let i = -20; i <= -1; i++) {
    const status = Math.random() > 0.1 ? 'COMPLETED' : 'CANCELLED';
    const resource = i % 2 === 0 ? barberJohn : barberTom;
    const asset =
      i % 3 === 0 ? vipRoom : i % 2 === 0 ? barberChair1 : barberChair2;
    const service =
      i % 3 === 0
        ? fullServicePackage
        : i % 2 === 0
          ? haircutService
          : beardTrimService;
    barberPast.push({
      startTime: daysFromNow(i, 10),
      endTime: daysFromNow(i, 10, 30),
      status,
      userId: customers[Math.abs(i) % customers.length].id,
      serviceId: service.id,
      branchId: barberMainBranch.id,
      resourceId: resource.id,
      assetId: asset.id,
      paymentStatus: status === 'COMPLETED' ? 'PAID' : 'UNPAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
    });
  }

  await prisma.booking.createMany({ data: [...barberUpcoming, ...barberPast] });

  // Barber reviews
  const barberReviewTexts = [
    { rating: 5, comment: "John is a legend! Best haircut I've ever had." },
    { rating: 4, comment: 'Tom did a clean fade, very happy with the result.' },
    {
      rating: 5,
      comment:
        'The full service package is incredible value. Highly recommend!',
    },
    {
      rating: 5,
      comment: 'Always consistent quality. My go-to barbershop in Cairo.',
    },
    {
      rating: 3,
      comment:
        'Good cut but had to wait. Would help to have better time management.',
    },
    {
      rating: 4,
      comment: 'Clean place, professional barbers, affordable prices.',
    },
    {
      rating: 5,
      comment:
        'John shaped my beard perfectly. Exactly what I was looking for.',
    },
    {
      rating: 4,
      comment:
        'VIP Room experience was worth it. Very private and comfortable.',
    },
  ];

  for (let i = 0; i < barberReviewTexts.length; i++) {
    await prisma.review.create({
      data: {
        business: { connect: { id: barbershop.id } },
        user: { connect: { id: customers[i % customers.length].id } },
        service: {
          connect: {
            id: i % 2 === 0 ? haircutService.id : fullServicePackage.id,
          },
        },
        rating: barberReviewTexts[i].rating,
        comment: barberReviewTexts[i].comment,
      },
    });
  }

  console.log('✅ Seeded Barbershop with bookings + reviews');

  // ═══════════════════════════════════════════════════════════════
  // 6. BUSINESS 3: FitLife Gym (STATIC mode classes)
  // ═══════════════════════════════════════════════════════════════
  const gym = await prisma.business.create({
    data: {
      name: 'FitLife Gym & Fitness',
      email: 'gym@bookly.com',
      description: 'Modern gym with group fitness classes',
      approved: true,
      slug: 'fitlife-gym',
      logo: gymLogo.id,
      coverImage: gymCover.id,
      openingHours: {
        mon: { start: '06:00', end: '22:00' },
        tue: { start: '06:00', end: '22:00' },
        wed: { start: '06:00', end: '22:00' },
        thu: { start: '06:00', end: '22:00' },
        fri: { start: '06:00', end: '22:00' },
        sat: { start: '08:00', end: '20:00' },
        sun: { start: '08:00', end: '18:00' },
      },
      settings: {
        create: {
          bookingPolicies: {
            autoConfirmation: true,
            cancellationPolicy: {
              enabled: true,
              hoursBeforeAppointment: 4,
            },
            reschedulePolicy: {
              enabled: true,
              hoursBeforeAppointment: 4,
            },
          },
          schedulingSettings: {
            allowOverbooking: true,
            overbookingPercentage: 10,
          },
          customerSettings: {
            guestCheckout: false,
            requireEmail: true,
            requirePhone: true,
          },
        },
      },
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

  const zumbaService = await prisma.service.create({
    data: {
      name: 'Zumba Class',
      description: 'High-energy dance fitness class',
      duration: 60,
      price: 15,
      color: '#FF1493',
      business: { connect: { id: gym.id } },
      categories: { connect: { id: createdCategories[3].id } },
      location: 'Studio A',
      resourceRequirements: { create: [{ subType: 'ROOM', quantity: 1 }] },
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
      resourceRequirements: { create: [{ subType: 'ROOM', quantity: 1 }] },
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
      resourceRequirements: { create: [{ subType: 'ROOM', quantity: 1 }] },
    },
  });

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

  const studioA = await prisma.resource.create({
    data: {
      name: 'Studio A',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'STATIC',
      description: 'Large fitness studio for group classes',
      color: '#FF1493',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: zumbaService.id }] },
      maxConcurrent: 25,
      isActive: true,
    },
  });

  const studioB = await prisma.resource.create({
    data: {
      name: 'Studio B',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'STATIC',
      description: 'Quiet studio for yoga and meditation',
      color: '#00CED1',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: yogaService.id }] },
      maxConcurrent: 15,
      isActive: true,
    },
  });

  const spinStudio = await prisma.resource.create({
    data: {
      name: 'Spin Studio',
      type: 'ASSET',
      subType: 'ROOM',
      bookingMode: 'DYNAMIC',
      description: 'Indoor cycling room with 20 bikes',
      color: '#FF4500',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: spinService.id }] },
      maxConcurrent: 20,
      slotInterval: 45,
      slotDuration: 45,
      isActive: true,
    },
  });

  await prisma.resource.create({
    data: {
      name: 'Maria Instructor',
      type: 'STAFF',
      bookingMode: 'STATIC',
      title: 'Fitness Instructor',
      color: '#FF69B4',
      branch: { connect: { id: gymBranch.id } },
      services: { connect: [{ id: zumbaService.id }, { id: yogaService.id }] },
      isActive: true,
    },
  });

  const instructorKarim = await prisma.resource.create({
    data: {
      name: 'Karim Spin',
      type: 'STAFF',
      bookingMode: 'DYNAMIC',
      title: 'Spin Instructor',
      color: '#FF4500',
      branch: { connect: { id: gymBranch.id } },
      slotInterval: 45,
      slotDuration: 45,
      services: { connect: [{ id: spinService.id }] },
      isActive: true,
    },
  });

  for (let day = 1; day <= 6; day++) {
    await prisma.schedule.createMany({
      data: [
        {
          resourceId: instructorKarim.id,
          dayOfWeek: day,
          startTime: '07:00',
          endTime: '19:00',
        },
        {
          branchId: gymBranch.id,
          dayOfWeek: day,
          startTime: '06:00',
          endTime: '22:00',
        },
      ],
    });
  }
  await prisma.schedule.create({
    data: {
      branchId: gymBranch.id,
      dayOfWeek: 0,
      startTime: '08:00',
      endTime: '18:00',
    },
  });

  // Gym STATIC sessions
  const gymSessions = await prisma.session.createManyAndReturn({
    data: [
      {
        name: 'Morning Zumba',
        description: 'Start your day with energy!',
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        maxParticipants: 25,
        resourceId: studioA.id,
        serviceId: zumbaService.id,
        price: 15,
        isActive: true,
      },
      {
        name: 'Morning Zumba',
        description: 'Start your day with energy!',
        dayOfWeek: 3,
        startTime: '09:00',
        endTime: '10:00',
        maxParticipants: 25,
        resourceId: studioA.id,
        serviceId: zumbaService.id,
        price: 15,
        isActive: true,
      },
      {
        name: 'Evening Zumba Party',
        description: 'Dance away the stress!',
        dayOfWeek: 2,
        startTime: '18:00',
        endTime: '19:00',
        maxParticipants: 25,
        resourceId: studioA.id,
        serviceId: zumbaService.id,
        price: 15,
        isActive: true,
      },
      {
        name: 'Evening Zumba Party',
        dayOfWeek: 4,
        startTime: '18:00',
        endTime: '19:00',
        maxParticipants: 25,
        resourceId: studioA.id,
        serviceId: zumbaService.id,
        price: 15,
        isActive: true,
      },
      {
        name: 'Sunrise Yoga',
        description: 'Peaceful morning yoga',
        dayOfWeek: 2,
        startTime: '07:00',
        endTime: '08:15',
        maxParticipants: 15,
        resourceId: studioB.id,
        serviceId: yogaService.id,
        price: 20,
        isActive: true,
      },
      {
        name: 'Sunset Yoga',
        description: 'Unwind after work',
        dayOfWeek: 4,
        startTime: '19:00',
        endTime: '20:15',
        maxParticipants: 15,
        resourceId: studioB.id,
        serviceId: yogaService.id,
        price: 20,
        isActive: true,
      },
    ],
  });

  // Gym bookings: static session bookings + spin dynamic bookings
  const gymBookings: any[] = [];
  for (let d = 1; d <= 10; d++) {
    // Multiple participants per session each upcoming week
    for (let p = 0; p < 3; p++) {
      gymBookings.push({
        startTime: daysFromNow(d, 9),
        endTime: daysFromNow(d, 10),
        status: 'CONFIRMED',
        userId: customers[p % customers.length].id,
        serviceId: zumbaService.id,
        branchId: gymBranch.id,
        resourceId: studioA.id,
        sessionId: gymSessions[0].id,
        assetId: null,
        paymentStatus: 'PAID',
        paymentMethod: 'card',
        bookedBy: 'client',
        notes: `Zumba slot day+${d} participant ${p + 1}`,
      });
    }
    // Spin dynamic
    gymBookings.push({
      startTime: daysFromNow(d, 8),
      endTime: daysFromNow(d, 8, 45),
      status: 'CONFIRMED',
      userId: customers[d % customers.length].id,
      serviceId: spinService.id,
      branchId: gymBranch.id,
      resourceId: spinStudio.id,
      assetId: null,
      paymentStatus: 'PAID',
      paymentMethod: 'card',
      bookedBy: 'client',
      notes: `Spin day+${d}`,
    });
  }
  // Past gym bookings
  for (let i = -15; i <= -1; i++) {
    gymBookings.push({
      startTime: daysFromNow(i, 9),
      endTime: daysFromNow(i, 10),
      status: 'COMPLETED',
      userId: customers[Math.abs(i) % customers.length].id,
      serviceId: zumbaService.id,
      branchId: gymBranch.id,
      resourceId: studioA.id,
      sessionId: gymSessions[0].id,
      assetId: null,
      paymentStatus: 'PAID',
      paymentMethod: 'card',
      bookedBy: 'client',
    });
  }

  await prisma.booking.createMany({ data: gymBookings });

  // Gym reviews
  const gymReviews = [
    {
      rating: 5,
      comment: "Maria's Zumba classes are the best! So energetic and fun.",
    },
    {
      rating: 5,
      comment:
        'The spin class with Karim is intense but amazing. Great workout!',
    },
    {
      rating: 4,
      comment: 'Sunrise yoga is so peaceful. Perfect way to start the day.',
    },
    {
      rating: 4,
      comment: 'Great facilities, clean studios, and professional instructors.',
    },
    {
      rating: 3,
      comment: 'Good classes but the studio can get a bit crowded.',
    },
    {
      rating: 5,
      comment: 'Been coming here for 3 months and loving every session!',
    },
  ];

  for (let i = 0; i < gymReviews.length; i++) {
    await prisma.review.create({
      data: {
        business: { connect: { id: gym.id } },
        user: { connect: { id: customers[i % customers.length].id } },
        service: {
          connect: { id: i % 2 === 0 ? zumbaService.id : yogaService.id },
        },
        rating: gymReviews[i].rating,
        comment: gymReviews[i].comment,
      },
    });
  }

  console.log('✅ Seeded FitLife Gym with STATIC classes + bookings + reviews');

  // ═══════════════════════════════════════════════════════════════
  // 7. BUSINESS 4: MediCare Clinic (STATIC doctor slots, NO auto-confirm)
  // ═══════════════════════════════════════════════════════════════
  const clinic = await prisma.business.create({
    data: {
      name: 'MediCare Clinic',
      email: 'clinic@bookly.com',
      description: 'Family healthcare clinic',
      approved: true,
      slug: 'medicare-clinic',
      logo: clinicLogo.id,
      coverImage: clinicCover.id,
      openingHours: {
        mon: { start: '08:00', end: '18:00' },
        tue: { start: '08:00', end: '18:00' },
        wed: { start: '08:00', end: '18:00' },
        thu: { start: '08:00', end: '18:00' },
        fri: { start: '08:00', end: '16:00' },
        sat: { start: '09:00', end: '14:00' },
        sun: null,
      },
      settings: {
        create: {
          bookingPolicies: {
            autoConfirmation: false, // ← manual confirm by doctor's office
            cancellationPolicy: { enabled: true, hoursBeforeAppointment: 12 },
            reschedulePolicy: { enabled: true, hoursBeforeAppointment: 12 },
          },
          customerSettings: {
            guestCheckout: false,
            requireEmail: true,
            requirePhone: true,
          },
        },
      },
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

  const consultationClinic = await prisma.service.create({
    data: {
      name: 'General Consultation',
      description: 'General health checkup',
      duration: 30,
      price: 50,
      color: '#4169E1',
      business: { connect: { id: clinic.id } },
      categories: { connect: { id: createdCategories[4].id } },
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

  const drAhmed = await prisma.resource.create({
    data: {
      name: 'Dr. Ahmed Hassan',
      type: 'STAFF',
      bookingMode: 'STATIC',
      title: 'General Practitioner',
      color: '#4169E1',
      branch: { connect: { id: clinicBranch.id } },
      services: {
        connect: [{ id: consultationClinic.id }, { id: followUp.id }],
      },
      isActive: true,
    },
  });

  const drSara = await prisma.resource.create({
    data: {
      name: 'Dr. Sara Mohamed',
      type: 'STAFF',
      bookingMode: 'DYNAMIC',
      title: 'Family Medicine',
      color: '#32CD32',
      branch: { connect: { id: clinicBranch.id } },
      slotInterval: 15,
      slotDuration: null,
      services: {
        connect: [{ id: consultationClinic.id }, { id: followUp.id }],
      },
      isActive: true,
    },
  });

  for (let day = 1; day <= 5; day++) {
    await prisma.schedule.createMany({
      data: [
        {
          resourceId: drSara.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '17:00',
        },
        {
          branchId: clinicBranch.id,
          dayOfWeek: day,
          startTime: '08:00',
          endTime: '18:00',
        },
      ],
    });
  }
  await prisma.schedule.createMany({
    data: [
      {
        branchId: clinicBranch.id,
        dayOfWeek: 5,
        startTime: '08:00',
        endTime: '16:00',
      },
      {
        branchId: clinicBranch.id,
        dayOfWeek: 6,
        startTime: '09:00',
        endTime: '14:00',
      },
    ],
  });

  // Dr. Ahmed STATIC sessions
  for (let day = 1; day <= 4; day++) {
    await prisma.session.createMany({
      data: [
        {
          name: 'Morning Consultations',
          description: 'General consultation slot',
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '12:00',
          maxParticipants: 6,
          resourceId: drAhmed.id,
          serviceId: consultationClinic.id,
          price: 50,
          isActive: true,
        },
        {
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
      ],
    });
  }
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
      price: 60,
      isActive: true,
    },
  });

  // Clinic bookings (upcoming – PENDING because autoConfirmation=false)
  const clinicBookings: any[] = [];
  for (let d = 1; d <= 8; d++) {
    clinicBookings.push(
      {
        startTime: daysFromNow(d, 9),
        endTime: daysFromNow(d, 9, 30),
        status: 'PENDING',
        userId: customers[d % customers.length].id,
        serviceId: consultationClinic.id,
        branchId: clinicBranch.id,
        resourceId: drSara.id,
        paymentStatus: 'UNPAID',
        paymentMethod: 'cash',
        bookedBy: 'client',
        notes: `Dr Sara pending day+${d}`,
      },
      {
        startTime: daysFromNow(d, 11),
        endTime: daysFromNow(d, 11, 30),
        status: 'CONFIRMED',
        userId: customers[(d + 1) % customers.length].id,
        serviceId: consultationClinic.id,
        branchId: clinicBranch.id,
        resourceId: drAhmed.id,
        paymentStatus: 'UNPAID',
        paymentMethod: 'cash',
        bookedBy: 'client',
        notes: `Dr Ahmed static day+${d}`,
      },
    );
  }
  // Past clinic
  for (let i = -10; i <= -1; i++) {
    clinicBookings.push({
      startTime: daysFromNow(i, 10),
      endTime: daysFromNow(i, 10, 30),
      status: 'COMPLETED',
      userId: customers[Math.abs(i) % customers.length].id,
      serviceId: i % 2 === 0 ? consultationClinic.id : followUp.id,
      branchId: clinicBranch.id,
      resourceId: i % 2 === 0 ? drSara.id : drAhmed.id,
      paymentStatus: 'PAID',
      paymentMethod: 'cash',
      bookedBy: 'client',
    });
  }
  await prisma.booking.createMany({ data: clinicBookings });

  // Clinic reviews
  const clinicReviews = [
    {
      rating: 5,
      comment:
        'Dr. Sara is incredibly thorough and caring. Best doctor experience ever.',
    },
    {
      rating: 4,
      comment:
        'Dr. Ahmed is knowledgeable. A bit hard to get an appointment but worth it.',
    },
    {
      rating: 5,
      comment: 'Quick follow-up visit, Dr. Sara addressed all my concerns.',
    },
    {
      rating: 4,
      comment: 'Professional staff and clean clinic. Felt well taken care of.',
    },
  ];

  for (let i = 0; i < clinicReviews.length; i++) {
    await prisma.review.create({
      data: {
        business: { connect: { id: clinic.id } },
        user: { connect: { id: customers[i % customers.length].id } },
        service: {
          connect: { id: i % 2 === 0 ? consultationClinic.id : followUp.id },
        },
        rating: clinicReviews[i].rating,
        comment: clinicReviews[i].comment,
      },
    });
  }

  console.log('✅ Seeded MediCare Clinic with bookings + reviews');

  // ═══════════════════════════════════════════════════════════════
  // 8. BUSINESS 5: PadelZone Sports Club (DYNAMIC courts)
  // ═══════════════════════════════════════════════════════════════
  const padelClub = await prisma.business.create({
    data: {
      name: 'PadelZone Sports Club',
      email: 'padel@bookly.com',
      description: 'Premium padel courts',
      approved: true,
      slug: 'padelzone',
      logo: padelLogo.id,
      coverImage: padelCover.id,
      openingHours: {
        mon: { start: '07:00', end: '23:00' },
        tue: { start: '07:00', end: '23:00' },
        wed: { start: '07:00', end: '23:00' },
        thu: { start: '07:00', end: '23:00' },
        fri: { start: '07:00', end: '23:00' },
        sat: { start: '06:00', end: '24:00' },
        sun: { start: '06:00', end: '22:00' },
      },
      settings: {
        create: {
          bookingPolicies: {
            autoConfirmation: true,
            cancellationPolicy: { enabled: true, hoursBeforeAppointment: 6 },
            reschedulePolicy: { enabled: true, hoursBeforeAppointment: 6 },
          },
          schedulingSettings: {
            allowOverbooking: false,
            allowWalkIns: false,
          },
          customerSettings: { guestCheckout: true, requireEmail: true },
        },
      },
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
      resourceRequirements: { create: [{ subType: 'ROOM', quantity: 1 }] },
    },
  });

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

  const padelCoachMina = await prisma.resource.create({
    data: {
      name: 'Mina Hassan',
      type: 'STAFF',
      bookingMode: 'DYNAMIC',
      title: 'Head Padel Coach',
      color: '#1E90FF',
      branch: { connect: { id: padelBranch.id } },
      services: { connect: [{ id: padelService.id }] },
      maxConcurrent: 2,
      slotInterval: 30,
      slotDuration: null,
      isActive: true,
    },
  });

  const padelCoachOmar = await prisma.resource.create({
    data: {
      name: 'Omar Khaled',
      type: 'STAFF',
      bookingMode: 'DYNAMIC',
      title: 'Padel Coach',
      color: '#00B894',
      branch: { connect: { id: padelBranch.id } },
      services: { connect: [{ id: padelService.id }] },
      maxConcurrent: 2,
      slotInterval: 30,
      slotDuration: null,
      isActive: true,
    },
  });

  const padelCoaches = [padelCoachMina, padelCoachOmar];

  const padelCourts: any[] = [];
  for (let n = 1; n <= 3; n++) {
    const court = await prisma.resource.create({
      data: {
        name: n < 3 ? `Court ${n}` : 'Court 3 (Outdoor)',
        type: 'ASSET',
        subType: 'ROOM',
        bookingMode: 'DYNAMIC',
        description:
          n < 3 ? 'Indoor padel court' : 'Outdoor padel court with lights',
        color: n < 3 ? '#00FF7F' : '#32CD32',
        branch: { connect: { id: padelBranch.id } },
        services: { connect: [{ id: padelService.id }] },
        maxConcurrent: 1,
        slotInterval: 30,
        slotDuration: 90,
        isActive: true,
      },
    });
    padelCourts.push(court);
  }

  for (let day = 0; day <= 6; day++) {
    const startTime = day === 0 || day === 6 ? '06:00' : '07:00';
    const endTime = day === 6 ? '24:00' : day === 0 ? '22:00' : '23:00';
    for (const coach of padelCoaches) {
      await prisma.schedule.create({
        data: { resourceId: coach.id, dayOfWeek: day, startTime, endTime },
      });
    }
    for (const court of padelCourts) {
      await prisma.schedule.create({
        data: { resourceId: court.id, dayOfWeek: day, startTime, endTime },
      });
    }
    await prisma.schedule.create({
      data: { branchId: padelBranch.id, dayOfWeek: day, startTime, endTime },
    });
  }

  // Padel upcoming bookings: all 3 courts heavily booked
  const padelBookings: any[] = [];
  for (let d = 1; d <= 12; d++) {
    const coachA = padelCoaches[d % padelCoaches.length];
    const coachB = padelCoaches[(d + 1) % padelCoaches.length];
    // Morning slots – courts 1 and 2
    padelBookings.push(
      {
        startTime: daysFromNow(d, 8),
        endTime: daysFromNow(d, 9, 30),
        status: 'CONFIRMED',
        userId: customers[d % customers.length].id,
        serviceId: padelService.id,
        branchId: padelBranch.id,
        resourceId: coachA.id,
        assetId: padelCourts[0].id,
        paymentStatus: 'PAID',
        paymentMethod: 'card',
        bookedBy: 'client',
        notes: `Court 1 day+${d} morning`,
      },
      {
        startTime: daysFromNow(d, 8),
        endTime: daysFromNow(d, 9, 30),
        status: 'CONFIRMED',
        userId: customers[(d + 1) % customers.length].id,
        serviceId: padelService.id,
        branchId: padelBranch.id,
        resourceId: coachB.id,
        assetId: padelCourts[1].id,
        paymentStatus: 'PAID',
        paymentMethod: 'card',
        bookedBy: 'client',
        notes: `Court 2 day+${d} morning`,
      },
      // Afternoon
      {
        startTime: daysFromNow(d, 17),
        endTime: daysFromNow(d, 18, 30),
        status: 'CONFIRMED',
        userId: customers[(d + 2) % customers.length].id,
        serviceId: padelService.id,
        branchId: padelBranch.id,
        resourceId: coachA.id,
        assetId: padelCourts[2].id,
        paymentStatus: 'UNPAID',
        paymentMethod: 'card',
        bookedBy: 'client',
        notes: `Court 3 outdoor day+${d} afternoon`,
      },
    );
  }
  // Past padel
  for (let i = -12; i <= -1; i++) {
    const coach = padelCoaches[Math.abs(i) % padelCoaches.length];
    const court = padelCourts[Math.abs(i) % 3];
    padelBookings.push({
      startTime: daysFromNow(i, 10),
      endTime: daysFromNow(i, 11, 30),
      status: Math.random() > 0.1 ? 'COMPLETED' : 'CANCELLED',
      userId: customers[Math.abs(i) % customers.length].id,
      serviceId: padelService.id,
      branchId: padelBranch.id,
      resourceId: coach.id,
      assetId: court.id,
      paymentStatus: 'PAID',
      paymentMethod: 'card',
      bookedBy: 'client',
    });
  }
  await prisma.booking.createMany({ data: padelBookings });

  // Padel reviews
  const padelReviews = [
    {
      rating: 5,
      comment: 'Best padel courts in the city! Great surface and lighting.',
    },
    {
      rating: 5,
      comment:
        'Court 3 outdoor experience is fantastic at night with the lights on.',
    },
    {
      rating: 4,
      comment:
        'Easy to book online, courts are well maintained. Highly recommend.',
    },
    {
      rating: 4,
      comment: 'Good value for 90 minutes. Will definitely book again.',
    },
    {
      rating: 5,
      comment:
        'The outdoor court is a gem! Playing padel here is a real treat.',
    },
  ];

  for (let i = 0; i < padelReviews.length; i++) {
    await prisma.review.create({
      data: {
        business: { connect: { id: padelClub.id } },
        user: { connect: { id: customers[i % customers.length].id } },
        service: { connect: { id: padelService.id } },
        rating: padelReviews[i].rating,
        comment: padelReviews[i].comment,
      },
    });
  }

  console.log('✅ Seeded PadelZone with DYNAMIC courts + bookings + reviews');

  // ═══════════════════════════════════════════════════════════════
  // 9. VERIFIED EMPTY BUSINESSES (for onboarding/testing scenarios)
  //    These have approved business shells + verified owner admins,
  //    but intentionally no branches/services/staff/assets/bookings.
  // ═══════════════════════════════════════════════════════════════
  const emptyBusinessFixtures = [
    {
      name: 'Demo Empty Spa',
      slug: 'demo-empty-spa',
      businessEmail: 'demo-empty-spa@zerv.app',
      adminEmail: 'demo-empty-spa-admin@zerv.app',
      phone: '+201500000001',
      website: 'https://demo-empty-spa.zerv.app',
    },
    {
      name: 'Demo Empty Salon',
      slug: 'demo-empty-salon',
      businessEmail: 'demo-empty-salon@zerv.app',
      adminEmail: 'demo-empty-salon-admin@zerv.app',
      phone: '+201500000002',
      website: 'https://demo-empty-salon.zerv.app',
    },
    {
      name: 'Demo Empty Clinic',
      slug: 'demo-empty-clinic',
      businessEmail: 'demo-empty-clinic@zerv.app',
      adminEmail: 'demo-empty-clinic-admin@zerv.app',
      phone: '+201500000003',
      website: 'https://demo-empty-clinic.zerv.app',
    },
    {
      name: 'Demo Empty Fitness',
      slug: 'demo-empty-fitness',
      businessEmail: 'demo-empty-fitness@zerv.app',
      adminEmail: 'demo-empty-fitness-admin@zerv.app',
      phone: '+201500000004',
      website: 'https://demo-empty-fitness.zerv.app',
    },
    {
      name: 'Demo Empty Studio',
      slug: 'demo-empty-studio',
      businessEmail: 'demo-empty-studio@zerv.app',
      adminEmail: 'demo-empty-studio-admin@zerv.app',
      phone: '+201500000005',
      website: 'https://demo-empty-studio.zerv.app',
    },
  ] as const;

  const emptyBusinessResults: Array<{ name: string; adminEmail: string }> = [];

  for (const fixture of emptyBusinessFixtures) {
    const business = await prisma.business.create({
      data: {
        name: fixture.name,
        slug: fixture.slug,
        approved: true,
        email: fixture.businessEmail,
        phone: fixture.phone,
        website: fixture.website,
        description:
          'Verified demo account for empty-state testing. No branches or services are pre-seeded.',
        timezone: 'Africa/Cairo',
        language: 'en',
        openingHours: {
          mon: { start: '09:00', end: '17:00' },
          tue: { start: '09:00', end: '17:00' },
          wed: { start: '09:00', end: '17:00' },
          thu: { start: '09:00', end: '17:00' },
          fri: { start: '09:00', end: '17:00' },
          sat: null,
          sun: null,
        },
        location: {
          address: 'Cairo, Egypt',
          coordinates: { lat: 30.0444, lng: 31.2357 },
        },
        settings: {
          create: {
            bookingPolicies: {
              bookingLeadTime: 1,
              maxAdvanceBooking: 30,
              autoConfirmation: true,
              cancellationPolicy: {
                enabled: true,
                hoursBeforeAppointment: 24,
              },
              reschedulePolicy: {
                enabled: true,
                hoursBeforeAppointment: 24,
              },
              noShowPolicy: {
                restrictFutureBookings: false,
                restrictAfterCount: 3,
              },
            },
            schedulingSettings: {
              defaultSlotDuration: 30,
              bufferTimeBetweenAppointments: 0,
              allowWalkIns: true,
              allowOverbooking: false,
              overbookingPercentage: 0,
              overbookingType: 'percentage',
              overbookingFixedCount: 0,
              enableWaitlist: false,
            },
            paymentSettings: {
              requireDeposit: false,
              depositPercentage: 0,
              acceptedPaymentMethods: [
                'cash',
                'card',
                'bank_transfer',
                'digital_wallet',
              ],
              taxRate: 0,
              taxInclusive: false,
            },
            notificationSettings: {
              newBookingAlert: { email: true, sms: false, push: false },
              cancellationAlert: { email: true, sms: false, push: false },
              customerReminders: { enabled: true, beforeHours: [24] },
              staffNotifications: true,
              dailyDigest: { enabled: false, time: '09:00', recipients: [] },
            },
            customerSettings: {
              guestCheckout: true,
              requireEmail: true,
              requirePhone: true,
              showCustomerNotesToStaff: true,
            },
            calendarSettings: {
              defaultView: 'week',
              timeSlotDuration: 30,
              startOfWeek: 'monday',
              timeFormat: '12h',
              colorScheme: 'default',
              showWeekends: true,
              workingHoursStart: '09:00',
              workingHoursEnd: '17:00',
            },
            brandingSettings: {
              primaryColor: '#0A2C24',
              welcomeMessage: 'Welcome to Zerv',
              confirmationMessage: 'Your booking is confirmed.',
              bookingPageTheme: 'light',
            },
          },
        },
      },
    });

    await prisma.admin.create({
      data: {
        name: `${fixture.name} Owner`,
        email: fixture.adminEmail,
        password: passwordHash,
        businessId: business.id,
        isOwner: true,
        verified: true,
      },
    });

    emptyBusinessResults.push({
      name: fixture.name,
      adminEmail: fixture.adminEmail,
    });
  }

  console.log(
    `✅ Seeded ${emptyBusinessResults.length} verified empty demo businesses`,
  );

  // ─── Final Summary ───────────────────────────────────────────
  console.log('');
  console.log('🎉 SEED COMPLETE');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Businesses:');
  console.log('  1. Luxe Spa & Wellness  (spa-admin@bookly.com)');
  console.log('     cancel: ✅ 24h | reschedule: ✅ 48h | autoConfirm: yes');
  console.log('  2. The Barbershop       (barber-admin@bookly.com)');
  console.log(
    '     cancel: ❌ disabled | reschedule: ✅ 2h | autoConfirm: yes',
  );
  console.log('  3. FitLife Gym          (gym-admin@bookly.com)');
  console.log('     cancel: ✅ 4h | overbooking: +10% | guestCheckout: no');
  console.log('  4. MediCare Clinic      (clinic-admin@bookly.com)');
  console.log('     cancel: ✅ 12h | autoConfirm: no (PENDING)');
  console.log('  5. PadelZone            (padel-admin@bookly.com)');
  console.log('     cancel: ✅ 6h | 3 courts fully booked');
  console.log('  6. Demo Empty Spa       (demo-empty-spa-admin@zerv.app)');
  console.log('  7. Demo Empty Salon     (demo-empty-salon-admin@zerv.app)');
  console.log('  8. Demo Empty Clinic    (demo-empty-clinic-admin@zerv.app)');
  console.log('  9. Demo Empty Fitness   (demo-empty-fitness-admin@zerv.app)');
  console.log(' 10. Demo Empty Studio    (demo-empty-studio-admin@zerv.app)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Customers: jane@example.com, john@example.com,');
  console.log(
    '           sara@example.com, omar@example.com (all: password123)',
  );
  console.log(
    'Empty business admins: demo-empty-*-admin@zerv.app (password123)',
  );
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
