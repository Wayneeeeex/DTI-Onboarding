import { query, queryOne } from '../utils/db.js';
import { matchesMeetingType } from './phaseAdvancement.js';

/**
 * Computes deterministic, bug-free onboarding progress for a single user or multiple users.
 * 
 * Rules:
 * 1. Modules: All active modules in OnboardingModule (type != archived).
 * 2. Non-Module Requirements: All active requirements in Requirement that are NOT of type MODULE_COMPLETION (documents, forms).
 * 3. Required Meeting Criteria: Distinct meeting types required across all active phase criteria (type = MEETING_COMPLETED).
 * 
 * Steps Total = Modules + Non-Module Requirements + Required Meeting Criteria (minimum 1).
 * Steps Complete = Completed Modules + Approved Non-Module Submissions + Completed Required Meetings.
 * If user onboarding record is completed (completedAt != null), progress is 100% and stepsComplete = stepsTotal.
 */

export async function computeProgressForUsers(userIds) {
  if (!userIds || userIds.length === 0) return new Map();

  const placeholders = userIds.map(() => '?').join(',');

  // 1. Fetch system-wide curriculum definitions
  const [allModules, allNonModuleReqs, meetingCriteria] = await Promise.all([
    query(`SELECT id FROM OnboardingModule WHERE isArchived = false`, []),
    query(`SELECT id FROM Requirement WHERE isArchived = false AND (type != 'MODULE_COMPLETION' OR moduleId IS NULL)`, []),
    query(
      `SELECT DISTINCT pc.targetRef 
       FROM PhaseCriterion pc
       JOIN Phase p ON pc.phaseId = p.id
       WHERE pc.type = 'MEETING_COMPLETED' AND p.isArchived = false AND pc.targetRef IS NOT NULL`,
      []
    )
  ]);

  const totalModulesCount = allModules.length;
  const totalReqsCount = allNonModuleReqs.length;
  const requiredMeetingTypes = meetingCriteria.map(c => c.targetRef).filter(Boolean);
  const totalMeetingTypesCount = requiredMeetingTypes.length;

  const stepsTotal = Math.max(1, totalModulesCount + totalReqsCount + totalMeetingTypesCount);
  const nonModuleReqIds = new Set(allNonModuleReqs.map(r => r.id));

  // 2. Fetch user-specific progress data
  const [userRecords, userModuleProgress, userSubmissions, userMeetings] = await Promise.all([
    query(`SELECT userId, completedAt, phaseId FROM OnboardingRecord WHERE userId IN (${placeholders})`, userIds),
    query(`SELECT userId, moduleId, status FROM UserModuleProgress WHERE userId IN (${placeholders}) AND status = 'COMPLETED'`, userIds),
    query(`SELECT userId, requirementId, status FROM RequirementSubmission WHERE userId IN (${placeholders}) AND status = 'APPROVED'`, userIds),
    query(`SELECT employeeId, meetingType, status, completedAt FROM Meeting WHERE employeeId IN (${placeholders})`, userIds)
  ]);

  const recordMap = new Map(userRecords.map(r => [r.userId, r]));
  const progressMap = new Map();

  for (const userId of userIds) {
    const record = recordMap.get(userId);
    const completedModules = userModuleProgress.filter(p => p.userId === userId).length;
    
    // Only count approved submissions that correspond to non-module requirements
    const approvedNonModuleSubs = userSubmissions.filter(s => s.userId === userId && nonModuleReqIds.has(s.requirementId)).length;

    // Count distinct required meeting types completed by this user
    const empMeetings = userMeetings.filter(m => m.employeeId === userId && (m.status === 'COMPLETED' || m.completedAt !== null));
    let completedMeetingTypes = 0;
    for (const reqType of requiredMeetingTypes) {
      const isMet = empMeetings.some(m => matchesMeetingType(m.meetingType, reqType));
      if (isMet) completedMeetingTypes++;
    }

    let stepsComplete = completedModules + approvedNonModuleSubs + completedMeetingTypes;

    // Check if officially completed
    if (record?.completedAt || (stepsComplete >= stepsTotal && stepsTotal > 0)) {
      progressMap.set(userId, {
        stepsComplete: stepsTotal,
        stepsTotal,
        progressPercent: 100,
        isCompleted: true
      });
    } else {
      stepsComplete = Math.min(stepsTotal, stepsComplete);
      const progressPercent = stepsTotal > 0 ? Math.min(100, Math.round((stepsComplete / stepsTotal) * 100)) : 0;
      progressMap.set(userId, {
        stepsComplete,
        stepsTotal,
        progressPercent,
        isCompleted: false
      });
    }
  }

  return progressMap;
}

export async function computeProgressForUser(userId) {
  const map = await computeProgressForUsers([userId]);
  return map.get(userId) || { stepsComplete: 0, stepsTotal: 1, progressPercent: 0, isCompleted: false };
}
