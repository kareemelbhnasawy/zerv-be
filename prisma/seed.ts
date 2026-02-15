import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  try {
    const email = 'superadmin@bookly.com';
    const password = 'password';
    const hashedPassword = await bcrypt.hash(password, 10);
    const existing = await prisma.superAdmin.findUnique({ where: { email } });
    if (!existing) {
      await prisma.superAdmin.create({
        data: {
          email,
          password: hashedPassword,
          name: 'Bookly SuperAdmin',
        },
      });
      console.log(`✅ SuperAdmin created: ${email}`);
    } else {
      console.log(`⚠️ SuperAdmin already exists: ${email}`);
    }
  } catch (error) {
    console.error('Error during seed:', error);
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
