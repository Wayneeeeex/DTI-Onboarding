import prisma from '../utils/db.js';

/**
 * Checks if the user is eligible for the next phase and advances them if so.
 * This should be called after any action that might unblock a phase.
 */
export async function checkAndAdvancePhase(userId) {
  try {
    const record = await prisma.onboardingRecord.findUnique({
      where: { userId },
      include: { phase: { include: { criteria: true } } }
    });
    
    // Stop if no record, archived, or no current phase
    if (!record || record.isArchived || !record.phaseId) return;

    // 1. Data Pre-Fetching (Batching) to prevent N+1 query bottlenecks
    const [submissions, milestones, meetings, journalCount] = await Promise.all([
      prisma.requirementSubmission.findMany({ where: { userId, status: 'APPROVED' } }),
      prisma.milestone.findMany({ where: { userId, completedAt: { not: null } } }),
      prisma.meeting.findMany({
        where: {
          employeeId: userId,
          OR: [
            { completedAt: { not: null } },
            { status: 'COMPLETED' }
          ]
        }
      }),
      prisma.journalEntry.count({ where: { userId } })
    ]);

    const userContext = { submissions, milestones, meetings, journalCount };

    // 2. In-Memory Evaluation
    const results = record.phase.criteria.map(c => evaluateCriterion(c, userContext));

    // If all pass (and there are no criteria, it also passes)
    if (results.every(Boolean)) {
      const nextPhase = await prisma.phase.findFirst({
        where: { order: { gt: record.phase.order }, isArchived: false },
        orderBy: { order: 'asc' },
      });

      if (nextPhase) {
        await prisma.onboardingRecord.update({
          where: { userId },
          data: { phaseId: nextPhase.id },
        });
        console.log(`User ${userId} advanced to phase ${nextPhase.name}`);
        
        // Recursively check if they immediately qualify for the next phase too
        await checkAndAdvancePhase(userId);
      } else {
        // No next phase = completed
        if (!record.completedAt) {
          await prisma.onboardingRecord.update({
            where: { userId },
            data: { completedAt: new Date() },
          });
          console.log(`User ${userId} completed onboarding.`);
        }
      }
    }
  } catch (error) {
    console.error('Error in checkAndAdvancePhase:', error);
  }
}

function evaluateCriterion(criterion, context) {
  switch (criterion.type) {
    case 'REQUIREMENT_APPROVED':
      return checkRequirementApproved(criterion.targetRef, context.submissions);
    case 'MILESTONE_COMPLETED':
      return checkMilestoneCompleted(criterion.targetRef, context.milestones);
    case 'MEETING_COMPLETED':
      return checkMeetingCompleted(criterion.targetRef, context.meetings);
    case 'JOURNAL_MIN_COUNT':
      return checkJournalCount(criterion.minCount, context.journalCount);
    default:
      return false; // unknown criterion type = fail closed
  }
}

function checkRequirementApproved(requirementId, approvedSubmissions) {
  if (!requirementId) return false;
  return approvedSubmissions.some(sub => sub.requirementId === requirementId);
}

function checkMilestoneCompleted(type, completedMilestones) {
  if (!type) return false;
  return completedMilestones.some(ms => ms.type === type);
}

function checkMeetingCompleted(meetingType, completedMeetings) {
  if (!meetingType) return false;
  return completedMeetings.some(meeting => meeting.meetingType === meetingType);
}

function checkJournalCount(minCount, totalJournalCount) {
  if (!minCount) return false;
  return totalJournalCount >= minCount;
}
