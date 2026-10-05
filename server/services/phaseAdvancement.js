import { query, queryOne, genId } from '../utils/db.js';

// Hard stop against runaway recursion when a phase has zero criteria (every()
// on an empty array is true, so a phase chain of empty phases would cascade).
const MAX_CASCADE_DEPTH = 20;

/**
 * Evaluates the current phase's criteria and advances the user while all of
 * them are met. Never throws — callers use it on read paths (checklist
 * fetches) where a failure must not break the response.
 *
 * @returns {Promise<{advanced:boolean, phaseId:string|null, phaseName:string|null, unmet:string[], issue:string|null}>}
 */
export async function checkAndAdvancePhase(userId) {
  return cascade(userId, 0);
}

async function cascade(userId, depth) {
  const result = { advanced: false, phaseId: null, phaseName: null, unmet: [], issue: null };
  try {
    let record = await queryOne(
      `SELECT r.*, p.id as phase_id, p.name as phase_name, p.order as phase_order
       FROM OnboardingRecord r
       LEFT JOIN Phase p ON r.phaseId = p.id
       WHERE r.userId = ? AND r.isArchived = false`,
      [userId]
    );

    if (!record) {
      const user = await queryOne(`SELECT id, role FROM \`User\` WHERE id = ?`, [userId]);
      if (user && (user.role === 'EMPLOYEE' || user.role === 'DEVELOPER')) {
        const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
        const recId = genId();
        await query(
          `INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?, ?, ?, NOW(), false)`,
          [recId, userId, firstPhase?.id || null]
        );
        record = await queryOne(
          `SELECT r.*, p.id as phase_id, p.name as phase_name, p.order as phase_order
           FROM OnboardingRecord r
           LEFT JOIN Phase p ON r.phaseId = p.id
           WHERE r.userId = ? AND r.isArchived = false`,
          [userId]
        );
      }
    }

    if (!record) {
      result.issue = 'no_onboarding_record';
      return result;
    }

    if (!record.phaseId) {
      const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
      if (firstPhase) {
        await query(`UPDATE OnboardingRecord SET phaseId = ? WHERE id = ?`, [firstPhase.id, record.id]);
        record = await queryOne(
          `SELECT r.*, p.id as phase_id, p.name as phase_name, p.order as phase_order
           FROM OnboardingRecord r
           LEFT JOIN Phase p ON r.phaseId = p.id
           WHERE r.userId = ? AND r.isArchived = false`,
          [userId]
        );
      }
    }

    if (!record.phaseId) {
      result.issue = 'no_phase_assigned';
      console.warn(`[phaseAdvancement] User ${userId} has an OnboardingRecord with no phaseId — cannot evaluate or advance.`);
      return result;
    }
    // phaseId is set but the phase row is gone (or its order is NULL): the
    // `order > NULL` next-phase lookup below would silently match nothing,
    // which is how employees get stuck with no explanation.
    if (record.phase_order === null || record.phase_order === undefined) {
      result.issue = 'phase_not_found';
      console.warn(`[phaseAdvancement] User ${userId} references phaseId ${record.phaseId} but no active Phase row with an order was found — cannot advance.`);
      return result;
    }

    result.phaseId = record.phaseId;
    result.phaseName = record.phase_name;

    // Auto-heal legacy free-text meeting criterion targetRefs to valid ENUM values
    await query(
      `UPDATE PhaseCriterion 
       SET targetRef = 'COACHING_1MO' 
       WHERE type = 'MEETING_COMPLETED' 
         AND targetRef IN ('Coaching and Mentoring with Supervisor', 'Coaching_and_Mentoring_with_Supervisor', 'COACHING_AND_MENTORING_WITH_SUPERVISOR')`
    ).catch(() => {});

    const criteria = await query(
      `SELECT * FROM PhaseCriterion WHERE phaseId = ?`,
      [record.phaseId]
    );

    if (criteria.length === 0) {
      result.unmet = [];
    }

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
    result.unmet = criteria.filter((_, i) => !results[i]).map(describeCriterion);

    if (!results.every(Boolean)) return result;

    const nextPhase = await queryOne(
      `SELECT * FROM Phase WHERE \`order\` > ? AND isArchived = false ORDER BY \`order\` ASC LIMIT 1`,
      [record.phase_order]
    );

    if (nextPhase) {
      if (depth >= MAX_CASCADE_DEPTH) {
        result.issue = 'cascade_limit_reached';
        console.warn(`[phaseAdvancement] Stopped cascading for user ${userId} after ${depth} phases — check for phases with no criteria.`);
        return result;
      }
      await query(`UPDATE OnboardingRecord SET phaseId = ? WHERE userId = ?`, [nextPhase.id, userId]);
      console.log(`User ${userId} advanced to phase ${nextPhase.name}`);
      result.advanced = true;
      result.phaseId = nextPhase.id;
      result.phaseName = nextPhase.name;
      const deeper = await cascade(userId, depth + 1);
      if (deeper.phaseId) {
        result.phaseId = deeper.phaseId;
        result.phaseName = deeper.phaseName;
      }
      result.unmet = deeper.unmet;
      if (deeper.issue) result.issue = deeper.issue;
      return result;
    }

    if (!record.completedAt) {
      await query(`UPDATE OnboardingRecord SET completedAt = NOW() WHERE userId = ?`, [userId]);
      console.log(`User ${userId} completed onboarding.`);
    }
    return result;
  } catch (error) {
    result.issue = 'error';
    console.error('Error in checkAndAdvancePhase:', error);
    return result;
  }
}

function describeCriterion(c) {
  const base = c.type;
  if (c.type === 'JOURNAL_MIN_COUNT') return `${base} (needs ${c.minCount || 0} journal entries)`;
  return `${base} (${c.targetRef})`;
}

export function matchesMeetingType(meetingType, targetRef) {
  if (!meetingType || !targetRef) return false;
  if (meetingType === targetRef) return true;
  const normM = String(meetingType).trim().toUpperCase().replace(/[\s_-]+/g, '');
  const normT = String(targetRef).trim().toUpperCase().replace(/[\s_-]+/g, '');
  if (normM === normT) return true;

  const coaching1MoAliases = [
    'COACHING1MO',
    'COACHINGANDMENTORINGWITHSUPERVISOR',
    'COACHINGANDMENTORING',
    'COACHINGWITHSUPERVISOR',
    '1STMONTHCOACHING',
    'FIRSTMONTHCOACHING'
  ];
  if (coaching1MoAliases.includes(normM) && coaching1MoAliases.includes(normT)) return true;
  if (normM === 'COACHING1MO' && coaching1MoAliases.includes(normT)) return true;
  if (normT === 'COACHING1MO' && coaching1MoAliases.includes(normM)) return true;

  return false;
}

function evaluateCriterion(criterion, context) {
  switch (criterion.type) {
    case 'REQUIREMENT_APPROVED':
      return context.submissions.some(sub => sub.requirementId === criterion.targetRef);
    case 'MILESTONE_COMPLETED':
      return context.milestones.some(ms => ms.type === criterion.targetRef);
    case 'MEETING_COMPLETED':
      return context.meetings.some(m => matchesMeetingType(m.meetingType, criterion.targetRef));
    case 'JOURNAL_MIN_COUNT':
      return context.journalCount >= (criterion.minCount || 0);
    case 'MODULE_COMPLETED':
      return !!(context.completedModuleIds && context.completedModuleIds.has(criterion.targetRef));
    default:
      return false;
  }
}
