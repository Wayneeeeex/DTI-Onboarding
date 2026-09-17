import { query, queryOne } from '../utils/db.js';

/**
 * Checks if the user is eligible for the next phase and advances them if so.
 */
export async function checkAndAdvancePhase(userId) {
  try {
    const record = await queryOne(
      `SELECT r.*, p.id as phase_id, p.name as phase_name, p.order as phase_order
       FROM OnboardingRecord r
       LEFT JOIN Phase p ON r.phaseId = p.id
       WHERE r.userId = ? AND r.isArchived = false`,
      [userId]
    );

    if (!record || !record.phaseId) return;

    const criteria = await query(
      `SELECT * FROM PhaseCriterion WHERE phaseId = ?`,
      [record.phaseId]
    );

    const [submissions, milestones, meetings, journalRows, completedModules] = await Promise.all([
      query(`SELECT * FROM RequirementSubmission WHERE userId = ? AND status = 'APPROVED'`, [userId]),
      query(`SELECT * FROM Milestone WHERE userId = ? AND completedAt IS NOT NULL`, [userId]),
      query(`SELECT * FROM Meeting WHERE employeeId = ? AND (completedAt IS NOT NULL OR status = 'COMPLETED')`, [userId]),
      query(`SELECT COUNT(*) as cnt FROM JournalEntry WHERE userId = ?`, [userId]),
      query(`SELECT moduleId FROM UserModuleProgress WHERE userId = ? AND status = 'COMPLETED'`, [userId])
    ]);

    const journalCount = journalRows[0]?.cnt || 0;
    const userContext = { submissions, milestones, meetings, journalCount, completedModuleIds: new Set((completedModules || []).map(r => r.moduleId)) };

    const results = criteria.map(c => evaluateCriterion(c, userContext));

    if (results.every(Boolean)) {
      const nextPhase = await queryOne(
        `SELECT * FROM Phase WHERE \`order\` > ? AND isArchived = false ORDER BY \`order\` ASC LIMIT 1`,
        [record.phase_order]
      );

      if (nextPhase) {
        await query(`UPDATE OnboardingRecord SET phaseId = ? WHERE userId = ?`, [nextPhase.id, userId]);
        console.log(`User ${userId} advanced to phase ${nextPhase.name}`);
        await checkAndAdvancePhase(userId);
      } else {
        if (!record.completedAt) {
          await query(`UPDATE OnboardingRecord SET completedAt = NOW() WHERE userId = ?`, [userId]);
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
      return context.submissions.some(sub => sub.requirementId === criterion.targetRef);
    case 'MILESTONE_COMPLETED':
      return context.milestones.some(ms => ms.type === criterion.targetRef);
    case 'MEETING_COMPLETED':
      return context.meetings.some(m => m.meetingType === criterion.targetRef);
    case 'JOURNAL_MIN_COUNT':
      return context.journalCount >= (criterion.minCount || 0);
    case 'MODULE_COMPLETED':
      return !!(context.completedModuleIds && context.completedModuleIds.has(criterion.targetRef));
    default:
      return false;
  }
}
