import { matchesMeetingType } from './phaseAdvancement.js';

/**
 * Resolves the date a phase criterion was actually accomplished, per type.
 *
 * Returned as a plain 'YYYY-MM-DD' string on purpose. The DB hands back
 * "YYYY-MM-DD HH:MM:SS" via mysql2 dateStrings (server-local), so slicing the
 * date avoids feeding it to `new Date()`, which would re-interpret it as UTC
 * and shift the day backwards for users in UTC+8. Formatting is left to the
 * client so the displayed date matches what the server recorded.
 */
function toDateOnly(value) {
  if (!value) return null;
  const raw = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : null;
}

/**
 * Builds a resolver bound to one user's data.
 *
 * @param {object} ctx
 * @param {Array}  ctx.submissions      all RequirementSubmission rows for the user
 * @param {Array}  ctx.milestones       all Milestone rows for the user
 * @param {Array}  ctx.meetings         all Meeting rows for the employee
 * @param {Array}  ctx.moduleProgress   UserModuleProgress rows for the user
 * @param {string} ctx.latestJournalAt  createdAt of the most recent JournalEntry
 */
export function buildCompletedDateResolver({ submissions = [], milestones = [], meetings = [], moduleProgress = [], latestJournalAt = null } = {}) {
  const approvedSubs = submissions.filter(s => s.status === 'APPROVED');
  const doneMeetings = meetings.filter(m => m.completedAt !== null || m.status === 'COMPLETED');
  const moduleDates = new Map(moduleProgress.map(p => [p.moduleId, toDateOnly(p.completedAt)]));

  return function completedDateFor(crit) {
    switch (crit.type) {
      case 'REQUIREMENT_APPROVED': {
        const sub = approvedSubs.find(s => s.requirementId === crit.targetRef);
        if (!sub) return null;
        // Approval is what satisfies the criterion, so prefer reviewedAt;
        // fall back to submittedAt for auto-approved rows.
        return toDateOnly(sub.reviewedAt) || toDateOnly(sub.submittedAt);
      }
      case 'MILESTONE_COMPLETED': {
        const ms = milestones.find(m => m.type === crit.targetRef && m.completedAt !== null);
        return ms ? toDateOnly(ms.completedAt) : null;
      }
      case 'MEETING_COMPLETED': {
        const mt = doneMeetings.find(m => matchesMeetingType(m.meetingType, crit.targetRef));
        return mt ? toDateOnly(mt.completedAt) : null;
      }
      case 'JOURNAL_MIN_COUNT':
        // Threshold-based: date the most recent entry was written.
        return toDateOnly(latestJournalAt);
      case 'MODULE_COMPLETED':
        return moduleDates.get(crit.targetRef) || null;
      default:
        return null;
    }
  };
}