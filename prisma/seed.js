import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('devpassword123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@dev.local' },
    update: {},
    create: {
      fullName: 'Dev Admin',
      email: 'admin@dev.local',
      employeeId: 'DEV-001',
      passwordHash,
      role: 'ADMIN',
      mustChangePassword: false
    }
  });

  const mentor = await prisma.user.upsert({
    where: { email: 'mentor@dev.local' },
    update: {},
    create: {
      fullName: 'Senior Dev Mentor',
      email: 'mentor@dev.local',
      employeeId: 'DEV-M01',
      passwordHash,
      role: 'MENTOR',
      mustChangePassword: false
    }
  });

  const employee = await prisma.user.upsert({
    where: { email: 'employee@dev.local' },
    update: {},
    create: {
      fullName: 'Dev Employee',
      email: 'employee@dev.local',
      employeeId: 'DEV-002',
      passwordHash,
      role: 'EMPLOYEE',
      mustChangePassword: false,
      mentorId: mentor.id
    }
  });

  // Modules
  const mod1 = await prisma.onboardingModule.create({
    data: { title: 'Welcome & Orientation', order: 1 }
  });
  const mod2 = await prisma.onboardingModule.create({
    data: { title: 'Data Privacy Act Training', order: 2 }
  });
  const mod3 = await prisma.onboardingModule.create({
    data: { title: 'Future System Walkthrough', order: 3, openAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } // Opens in 7 days
  });

  // Progress
  await prisma.userModuleProgress.create({
    data: { userId: employee.id, moduleId: mod1.id, status: 'COMPLETED', completedAt: new Date() }
  });
  await prisma.userModuleProgress.create({
    data: { userId: employee.id, moduleId: mod2.id, status: 'IN_PROGRESS', startedAt: new Date() }
  });
  
  // Advice Request
  await prisma.adviceRequest.create({
    data: {
      menteeId: employee.id,
      mentorId: mentor.id,
      message: 'I am having trouble with the Data Privacy quiz.',
      status: 'PENDING'
    }
  });

  console.log('Seeded DB with Admin, Mentor, Employee, and Progress.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
