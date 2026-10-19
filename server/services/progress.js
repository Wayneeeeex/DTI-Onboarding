import { query, queryOne } from '../utils/db.js';

/**
 * Single source of truth for onboarding progress.
 *
 * This formula previously lived in two places (authController for the
 * employee's own view, supervisorController for the supervisor's view of the
 * same person) and they had already drifted: the supervisor copy still used
 * completedMeetings in the denominator, so a missed session counted against
 * the employee but not against the supervisor's view of them (verified:
 * employee 7/11 = 64% vs supervisor 7/10 = 70%). Both now call this.
 *
 * Progress = completed modules + approved requirements + completed meetings,
 * over all actionable modules + all requirements + all ASSIGNED meetings.
 * 100% requires everything genuinely done.
 */
export async function computeProgressForUser(userId) {
  const [record, allModules, allRequirements, userProgress, submissions, meetings] = await Promise.all([
    queryOne(`SELECT completedAt FROM OnboardingRecord WHERE userId = ?`, [userId]),
    // Modules scheduled to open in the future are excluded: they are not
    // actionable yet, so leaving them in the denominator would cap the person
    // below 100% for as long as the schedule runs.
    query(`SELECT id FROM OnboardingModule WHERE isArchived = false AND (openAt IS NULL OR openAt <= NOW())`, []),
    query(`SELECT id FROM Requirement WHERE isArchived = false`, []),
    query(`SELECT id FROM UserModuleProgress WHERE userId = ? AND status = 'COMPLETED'`, [userId]),
    query(`SELECT id FROM RequirementSubmission WHERE userId = ? AND status = 'APPROVED'`, [userId]),
    query(`SELECT id, completedAt, status FROM Meeting WHERE employeeId = ?`, [userId])
  ]);

  return summarizeProgress({ record, allModules, allRequirements, userProgress, submissions, meetings });
}

/**
 * Batch variant — one set of queries for many users, so a supervisor looking
 * at their team does not fan out into N round trips.
 * @param {string[]} userIds
 */
export async function computeProgressForUsers(userIds) {
  if (!userIds || userIds.length === 0) return new Map();

  const ids = userIds;
  const placeholders = ids.map(() => '?').join(',');
  const [records, allModules, allRequirements, userProgress, submissions, meetings] = await Promise.all([
    query(`SELECT userId, completedAt FROM OnboardingRecord WHERE userId IN (${placeholders})`, ids),
    query(`SELECT id FROM OnboardingModule WHERE isArchived = false AND (openAt IS NULL OR openAt <= NOW())`, []),
    query(`SELECT id FROM Requirement WHERE isArchived = false`, []),
    query(`SELECT userId FROM UserModuleProgress WHERE userId IN (${placeholders}) AND status = 'COMPLETED'`, ids),
    query(`SELECT userId FROM RequirementSubmission WHERE userId IN (${placeholders}) AND status = 'APPROVED'`, ids),
    query(`SELECT employeeId, completedAt, status FROM Meeting WHERE employeeId IN (${placeholders})`, ids)
  ]);

  const byUser = (rows, key) => {
    const map = new Map();
    for (const r of rows) {
      if (!map.has(r[key])) map.set(r[key], []);
      map.get(r[key]).push(r);
    }
    return map;
  };
  const recMap = byUser(records, 'userId');
  const progMap = byUser(userProgress, 'userId');
  const subMap = byUser(submissions, 'userId');
  const meetMap = byUser(meetings, 'employeeId');

  const out = new Map();
  for (const id of ids) {
    out.set(id, summarizeProgress({
      record: (recMap.get(id) || [])[0] || null,
      allModules,
      allRequirements,
      userProgress: progMap.get(id) || [],
      submissions: subMap.get(id) || [],
      meetings: meetMap.get(id) || []
    }));
  }
  return out;
}

// Shared arithmetic — kept pure so both callers cannot diverge.
export function summarizeProgress({ record, allModules = [], allRequirements = [], userProgress = [], submissions = [], meetings = [] }) {
  const completedModules = userProgress.length;
  const completedMeetings = meetings.filter(m => m.completedAt !== null || m.status === 'COMPLETED').length;
  const approvedSubmissions = submissions.length;
  // Every meeting assigned counts against them, including missed/postponed.
  const assignedMeetings = meetings.length;

  const stepsComplete = completedModules + completedMeetings + approvedSubmissions;
  const stepsTotal = allModules.length + allRequirements.length + assignedMeetings;

  const everythingDone =
    stepsTotal > 0 &&
    completedModules >= allModules.length &&
    approvedSubmissions >= allRequirements.length &&
    completedMeetings >= assignedMeetings;

  if (record?.completedAt || everythingDone) {
    return { stepsComplete: stepsTotal, stepsTotal, progressPercent: 100 };
  }

  const progressPercent = stepsTotal > 0 ? Math.min(100, Math.round((stepsComplete / stepsTotal) * 100)) : 0;
  return { stepsComplete, stepsTotal, progressPercent };
}