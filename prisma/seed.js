import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('devpassword123', 10);

  const admin = await prisma.user.create({
    data: {
      fullName: 'Dev Admin',
      email: 'admin@dev.local',
      employeeId: 'DEV-001',
      passwordHash,
      role: 'ADMIN'
    }
  });

  const employee = await prisma.user.create({
    data: {
      fullName: 'Dev Employee',
      email: 'employee@dev.local',
      employeeId: 'DEV-002',
      passwordHash,
      role: 'EMPLOYEE'
    }
  });

  await prisma.onboardingModule.createMany({
    data: [
      { title: 'Welcome & Orientation', order: 1 },
      { title: 'Data Privacy Act Training', order: 2 },
      { title: 'Systems Walkthrough', order: 3 }
    ]
  });

  console.log('Seeded:', { admin: admin.email, employee: employee.email });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
