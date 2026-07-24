import { prisma } from '../server/utils/db.js';
import bcrypt from 'bcryptjs';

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

  const supervisor = await prisma.user.upsert({
    where: { email: 'supervisor@dev.local' },
    update: {},
    create: {
      fullName: 'Senior Dev Supervisor',
      email: 'supervisor@dev.local',
      employeeId: 'DEV-M01',
      passwordHash,
      role: 'SUPERVISOR',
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
      supervisorId: supervisor.id
    }
  });

  const developer = await prisma.user.upsert({
    where: { email: 'developer@dev.local' },
    update: {},
    create: {
      fullName: 'Developer Account',
      email: 'developer@dev.local',
      employeeId: 'DEV-000',
      passwordHash,
      role: 'DEVELOPER',
      mustChangePassword: false
    }
  });

  // Phases
  const defaultPhases = [
    { name: 'PREPARATION', order: 1, description: 'Pre-employment prep' },
    { name: 'INTRODUCTION', order: 2, description: 'General Orientation' },
    { name: 'FIRST_MONTH', order: 3, description: 'Target Setting' },
    { name: 'DISCOVERY', order: 4, description: '3rd-6th Month Coaching' },
    { name: 'ENGAGEMENT', order: 5, description: '1st Year Coaching' },
    { name: 'COMPLETED', order: 6, description: 'Onboarding Done' }
  ];

  const createdPhases = {};
  for (const phase of defaultPhases) {
    createdPhases[phase.name] = await prisma.phase.upsert({
      where: { name: phase.name },
      update: {},
      create: phase
    });
  }

  // Seed Criteria
  // Introduction: requires pre-employment reqs
  await prisma.phaseCriterion.create({
    data: { phaseId: createdPhases['PREPARATION'].id, type: 'REQUIREMENT_APPROVED', targetRef: 'PRE_EMPLOYMENT_DOCS' }
  });
  
  // First Month: requires orientation meeting
  await prisma.phaseCriterion.create({
    data: { phaseId: createdPhases['INTRODUCTION'].id, type: 'MEETING_COMPLETED', targetRef: 'ORIENTATION' }
  });

  // Discovery: requires target setting meeting
  await prisma.phaseCriterion.create({
    data: { phaseId: createdPhases['FIRST_MONTH'].id, type: 'MEETING_COMPLETED', targetRef: 'TARGET_SETTING' }
  });

  // Engagement: requires 3mo/6mo coaching and 1 journal
  await prisma.phaseCriterion.create({
    data: { phaseId: createdPhases['DISCOVERY'].id, type: 'MEETING_COMPLETED', targetRef: 'COACHING_3MO' }
  });
  await prisma.phaseCriterion.create({
    data: { phaseId: createdPhases['DISCOVERY'].id, type: 'MEETING_COMPLETED', targetRef: 'COACHING_6MO' }
  });
  await prisma.phaseCriterion.create({
    data: { phaseId: createdPhases['DISCOVERY'].id, type: 'JOURNAL_MIN_COUNT', minCount: 1 }
  });

  // Completed: requires 1yr coaching
  await prisma.phaseCriterion.create({
    data: { phaseId: createdPhases['ENGAGEMENT'].id, type: 'MEETING_COMPLETED', targetRef: 'COACHING_1YR' }
  });
  // Modules
  const mod1 = await prisma.onboardingModule.create({
    data: { title: 'Welcome & Orientation', order: 1 }
  });
  const mod2 = await prisma.onboardingModule.create({
    data: { title: 'Data Privacy Act Training', order: 2 }
  });

  // Progress
  await prisma.userModuleProgress.create({
    data: { userId: employee.id, moduleId: mod1.id, status: 'COMPLETED', completedAt: new Date() }
  });
  await prisma.userModuleProgress.create({
    data: { userId: employee.id, moduleId: mod2.id, status: 'IN_PROGRESS', startedAt: new Date() }
  });
  
  console.log('Seeded DB with Admin, Supervisor, Employee, Phases, and Modules.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
