import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  try {
    console.log('🔍 Starting Database Diagnostics...');

    // 1. List All Businesses Summary
    const businesses = await prisma.business.findMany({
      include: {
        _count: {
          select: { services: true, branches: true, admins: true },
        },
        services: { select: { name: true, price: true } },
      },
    });

    console.log(`\n📊 Total Businesses Found: ${businesses.length}`);
    console.table(
      businesses.map((b) => ({
        id: b.id,
        name: b.name,
        email: b.email,
        approved: b.approved,
        Services: b._count.services,
        Branches: b._count.branches,
        PriceRange:
          b.services.length > 0
            ? `${Math.min(...b.services.map((s) => s.price))} - ${Math.max(...b.services.map((s) => s.price))}`
            : 'N/A',
      })),
    );

    // 2. Test the Price Filter Query (Simulate Controller Logic)
    console.log('\n🧪 Testing Price Query (gte: 0, lte: 999999)...');

    const priceFilter: any = { gte: 0, lte: 999999 };
    const filteredBusinesses = await prisma.business.findMany({
      where: {
        approved: true,
        services: { some: { price: priceFilter } },
      },
      select: { name: true },
    });

    console.log(`> Found ${filteredBusinesses.length} matches:`);
    filteredBusinesses.forEach((b) => console.log(`  - ${b.name}`));

    if (filteredBusinesses.length === 0) {
      console.log('❌ FILTER FAILED: No businesses match the price filter.');
    } else {
      console.log('✅ Filter works correctly.');
    }
  } catch (e) {
    console.error(e);
  } finally {
    await prisma.$disconnect();
  }
}

main();
