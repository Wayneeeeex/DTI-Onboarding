import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const developer = await prisma.user.findUnique({
    where: { email: 'developer@dev.local' }
  });

  if (!developer) {
    console.log("No developer account 'developer@dev.local' found in the database.");
    return;
  }

  console.log(`Purging ${developer.fullName} (${developer.email}) and related records...`);

  // Delete all child data related to developer's user ID
  const userId = developer.id;
  await prisma.$transaction([
    prisma.requirementSubmission.deleteMany({ where: { userId } }),
    prisma.meeting.deleteMany({ where: { employeeId: userId } }),
    prisma.journalEntry.deleteMany({ where: { userId } }),
    prisma.quizSubmission.deleteMany({ where: { userId } }),
    prisma.trainingRecord.deleteMany({ where: { userId } }),
    prisma.milestone.deleteMany({ where: { userId } }),
    prisma.onboardingRecord.deleteMany({ where: { userId } }),
    prisma.user.delete({ where: { id: userId } })
  ]);

  console.log("Developer account successfully deleted from the database.");
}

main().catch(console.error).finally(() => prisma.$disconnect());
