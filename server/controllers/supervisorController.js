import { query, queryOne, genId } from '../utils/db.js';
import { checkAndAdvancePhase, matchesMeetingType, MEETING_LABELS } from '../services/phaseAdvancement.js';
import { buildCompletedDateResolver } from '../services/criterionCompletion.js';
import { resolveStartDate } from '../services/startDate.js';
import { sendMeetingScheduledEmail, sendMeetingPostponedEmail } from '../services/emailService.js';

export async function getSupervisees(req, res) {
  try {
    const supervisorId = req.user.userId;
    const userRole = req.user.role;
    const isFullAccess = userRole === 'ADMIN' || userRole === 'DEVELOPER';

    let supervisees = await query(
      `SELECT u.id, u.fullName, u.email, u.employeeId, u.division, u.startDate, ep.position,
              r.id as recordId, r.startDate AS recordStartDate, r.completedAt,
              p.id as phaseId, p.name as phaseName, p.\`order\` as phaseOrder
       FROM \`User\` u
       LEFT JOIN EmployeeProfile ep ON u.id = ep.userId
       LEFT JOIN OnboardingRecord r ON u.id = r.userId
       LEFT JOIN Phase p ON r.phaseId = p.id
       WHERE (u.role = 'EMPLOYEE' OR u.role = 'PEER_PARTNER' OR u.role IS NOT NULL) ${isFullAccess ? '' : 'AND u.supervisorId = ?'}`,
      isFullAccess ? [] : [supervisorId]
    );

    if (!isFullAccess && supervisees.length === 0) {
      // Auto-assign first unassigned employee if supervisor has none
      const unassigned = await queryOne(
        `SELECT id FROM \`User\` WHERE role = 'EMPLOYEE' AND (supervisorId IS NULL OR supervisorId = '') LIMIT 1`,
        []
      );
      if (unassigned) {
        await query(`UPDATE \`User\` SET supervisorId = ? WHERE id = ?`, [supervisorId, unassigned.id]);
        supervisees = await query(
          `SELECT u.id, u.fullName, u.email, u.employeeId, u.division, u.startDate, ep.position,
                  r.id as recordId, r.startDate AS recordStartDate, r.completedAt,
                  p.id as phaseId, p.name as phaseName, p.\`order\` as phaseOrder
           FROM \`User\` u
           LEFT JOIN EmployeeProfile ep ON u.id = ep.userId
           LEFT JOIN OnboardingRecord r ON u.id = r.userId
           LEFT JOIN Phase p ON r.phaseId = p.id
           WHERE u.role = 'EMPLOYEE' AND u.supervisorId = ?`,
          [supervisorId]
        );
      }
    }

    if (supervisees.length === 0) {
      return res.json({ supervisees: [] });
    }

    const superviseeIds = supervisees.map(s => s.id);
    const placeholders = superviseeIds.map(() => '?').join(',');

    const [allModules, allRequirements, userProgress, submissions, meetings] = await Promise.all([
      query(`SELECT id FROM OnboardingModule WHERE isArchived = false`, []),
      query(`SELECT id FROM Requirement WHERE isArchived = false`, []),
      query(`SELECT userId, moduleId, status FROM UserModuleProgress WHERE userId IN (${placeholders})`, superviseeIds),
      query(`SELECT userId, requirementId FROM RequirementSubmission WHERE userId IN (${placeholders}) AND status = 'APPROVED'`, superviseeIds),
      query(`SELECT id, employeeId, completedAt, status FROM Meeting WHERE employeeId IN (${placeholders})`, superviseeIds)
    ]);

    const data = supervisees.map(s => {
      const completedModules = userProgress.filter(p => p.userId === s.id && p.status === 'COMPLETED').length;
      const completedMeetings = meetings.filter(m => m.employeeId === s.id && (m.completedAt !== null || m.status === 'COMPLETED')).length;
      const approvedSubmissions = submissions.filter(sub => sub.userId === s.id).length;

      let stepsComplete = completedModules + completedMeetings + approvedSubmissions;
      let stepsTotal = allModules.length + allRequirements.length + completedMeetings;

      // Root Cause Glitch Fix: If onboarding is officially completed or all modules & requirements are done
      if (s.completedAt || (allModules.length > 0 && completedModules >= allModules.length && approvedSubmissions >= allRequirements.length)) {
        stepsTotal = Math.max(stepsTotal, stepsComplete);
        stepsComplete = stepsTotal;
        return {
          id: s.id,
          fullName: s.fullName,
          position: s.position || 'Employee',
          email: s.email,
          employeeId: s.employeeId,
          division: s.division,
          startDate: resolveStartDate(s, { startDate: s.recordStartDate }),
          completedAt: s.completedAt ? new Date(s.completedAt).toLocaleDateString() : null,
          currentPhase: s.phaseName || 'PREPARATION',
          stepsComplete,
          stepsTotal,
          progressPercent: 100
        };
      }

      const progressPercent = stepsTotal > 0 ? Math.min(100, Math.round((stepsComplete / stepsTotal) * 100)) : 0;

      return {
        id: s.id,
        fullName: s.fullName,
        position: s.position || 'Employee',
        email: s.email,
        employeeId: s.employeeId,
        division: s.division,
        startDate: resolveStartDate(s, { startDate: s.recordStartDate }),
        completedAt: s.completedAt ? new Date(s.completedAt).toLocaleDateString() : null,
        currentPhase: s.phaseName || 'PREPARATION',
        stepsComplete,
        stepsTotal,
        progressPercent
      };
    });

    res.json({ supervisees: data });
  } catch (error) {
    console.error('getSupervisees error:', error);
    res.status(500).json({ error: 'Failed to fetch supervisees' });
  }
}

export async function getSuperviseeChecklist(req, res) {
  try {
    const { id } = req.params;

    const supervisee = await queryOne(
      `SELECT u.id, u.fullName, u.email, u.employeeId, u.division, u.supervisorId,
              r.id as recordId, r.phaseId, p.name as phaseName
       FROM \`User\` u
       LEFT JOIN OnboardingRecord r ON u.id = r.userId
       LEFT JOIN Phase p ON r.phaseId = p.id
       WHERE u.id = ?`,
      [id]
    );

    if (!supervisee) {
      return res.status(404).json({ error: 'Supervisee not found' });
    }

    if (req.user.role === 'SUPERVISOR' && supervisee.supervisorId !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied: not your supervisee' });
    }

    // Re-evaluate on read: keeps the progress this view shows in sync with
    // criteria satisfied outside our write paths. Read-only for supervisors.
    await checkAndAdvancePhase(id);

    const phases = await query(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC`, []);
    const phaseIds = phases.map(p => p.id);

    const [allRequirements, allCriteria, submissions, milestones, meetings, journalRows, quizSubmissions, completedModules, allModules, latestJournal] = await Promise.all([
      phaseIds.length ? query(`SELECT r.*, m.type as moduleType FROM Requirement r LEFT JOIN OnboardingModule m ON r.moduleId = m.id WHERE r.isArchived = false AND r.phaseId IN (${phaseIds.map(() => '?').join(',')}) ORDER BY r.\`order\` ASC`, phaseIds) : [],
      phaseIds.length ? query(`SELECT * FROM PhaseCriterion WHERE phaseId IN (${phaseIds.map(() => '?').join(',')})`, phaseIds) : [],
      query(`SELECT * FROM RequirementSubmission WHERE userId = ?`, [id]),
      query(`SELECT * FROM Milestone WHERE userId = ?`, [id]),
      query(`SELECT * FROM Meeting WHERE employeeId = ?`, [id]),
      query(`SELECT COUNT(*) as cnt FROM JournalEntry WHERE userId = ?`, [id]),
      query(`SELECT qs.*, q.title as quizTitle FROM QuizSubmission qs LEFT JOIN Quiz q ON qs.quizId = q.id WHERE qs.userId = ?`, [id]),
      query(`SELECT moduleId, completedAt FROM UserModuleProgress WHERE userId = ? AND status = 'COMPLETED'`, [id]),
      query(`SELECT id, title, type FROM OnboardingModule WHERE isArchived = false`, []),
      query(`SELECT MAX(createdAt) as latest FROM JournalEntry WHERE userId = ?`, [id])
    ]);

    const journalCount = journalRows[0]?.cnt || 0;
    const approvedSubs = submissions.filter(s => s.status === 'APPROVED');
    const completedMeetings = meetings.filter(m => m.completedAt !== null || m.status === 'COMPLETED');
    const completedModuleIds = new Set((completedModules || []).map(r => r.moduleId));
    const moduleMap = {};
    (allModules || []).forEach(m => { moduleMap[m.id] = m; });
    const requirementMap = {};
    (allRequirements || []).forEach(r => { requirementMap[r.id] = r; });
    const completedDateFor = buildCompletedDateResolver({
      submissions, milestones, meetings,
      moduleProgress: completedModules,
      latestJournalAt: latestJournal?.[0]?.latest
    });

    const formattedPhases = phases.map(phase => {
      const phaseReqs = allRequirements.filter(r => r.phaseId === phase.id);
      const phaseCriteria = allCriteria.filter(c => c.phaseId === phase.id);

      const requirementsStatus = phaseReqs.map(req => {
        const sub = submissions.find(s => s.requirementId === req.id);
        return {
          id: req.id,
          submissionId: sub ? sub.id : null,
          title: req.title,
          type: req.type,
          moduleId: req.moduleId,
          moduleType: req.moduleType || null,
          status: sub ? sub.status : 'NOT_STARTED',
          feedback: sub?.feedback || null,
          filePath: sub?.filePath || null,
          submittedAt: sub?.submittedAt || null,
          reviewedAt: sub?.reviewedAt || null
        };
      });

      const criteriaStatus = phaseCriteria.map(crit => {
        let isMet = false;
        let details = '';
        let orphan = false;
        switch (crit.type) {
          case 'REQUIREMENT_APPROVED': {
            const req = requirementMap[crit.targetRef];
            orphan = !req;
            isMet = approvedSubs.some(sub => sub.requirementId === crit.targetRef);
            details = req ? `Req: ${req.title}` : `Requirement ID: ${crit.targetRef} (no matching requirement — misconfigured)`;
            break;
          }
          case 'MILESTONE_COMPLETED':
            isMet = milestones.some(ms => ms.type === crit.targetRef && ms.completedAt !== null);
            details = `Milestone: ${crit.targetRef}`;
            break;
          case 'MEETING_COMPLETED':
            isMet = completedMeetings.some(m => matchesMeetingType(m.meetingType, crit.targetRef));
            details = `Meeting: ${MEETING_LABELS[crit.targetRef] || String(crit.targetRef).replace(/_/g, ' ')}`;
            break;
          case 'JOURNAL_MIN_COUNT':
            isMet = journalCount >= (crit.minCount || 0);
            details = `Journals: ${journalCount} / ${crit.minCount}`;
            break;
          case 'MODULE_COMPLETED': {
            const mod = moduleMap[crit.targetRef];
            isMet = completedModuleIds.has(crit.targetRef);
            details = `Module: ${mod ? mod.title : crit.targetRef}`;
            break;
          }
        }
        return {
          id: crit.id,
          type: crit.type,
          targetRef: crit.targetRef,
          minCount: crit.minCount,
          isMet,
          completedDate: isMet ? completedDateFor(crit) : null,
          details,
          orphan,
          requirementTitle: crit.type === 'REQUIREMENT_APPROVED' ? (requirementMap[crit.targetRef]?.title || null) : undefined,
          moduleTitle: crit.type === 'MODULE_COMPLETED' ? (moduleMap[crit.targetRef]?.title || null) : undefined,
          moduleType: crit.type === 'MODULE_COMPLETED' ? (moduleMap[crit.targetRef]?.type || null) : undefined
        };
      });

      return {
        id: phase.id,
        name: phase.name,
        description: phase.description,
        order: phase.order,
        requirements: requirementsStatus,
        criteria: criteriaStatus,
        completedReqs: requirementsStatus.filter(r => r.status === 'APPROVED').length,
        totalReqs: requirementsStatus.length,
        completedCrits: criteriaStatus.filter(c => c.isMet).length,
        totalCrits: criteriaStatus.length,
        isCurrent: (supervisee.phaseId || phases[0]?.id) === phase.id
      };
    });

    res.json({
      supervisee: {
        id: supervisee.id,
        fullName: supervisee.fullName,
        email: supervisee.email,
        employeeId: supervisee.employeeId,
        division: supervisee.division,
        currentPhase: supervisee.phaseName || 'PREPARATION'
      },
      checklist: formattedPhases,
      quizSubmissions: quizSubmissions.map(qs => ({
        ...qs,
        quiz: qs.quizTitle ? { title: qs.quizTitle } : null
      }))
    });
  } catch (error) {
    console.error('getSuperviseeChecklist error:', error);
    res.status(500).json({ error: 'Failed to fetch checklist details' });
  }
}

async function canUserModifyMeeting(meeting, user) {
  if (!meeting) return false;
  if (user.role === 'ADMIN' || user.role === 'DEVELOPER') return true;
  if (meeting.organizerId === user.userId) return true;
  const employee = await queryOne(`SELECT supervisorId FROM \`User\` WHERE id = ?`, [meeting.employeeId]);
  if (employee && employee.supervisorId === user.userId) return true;
  return false;
}

export async function getMeetings(req, res) {
  try {
    const userId = req.user.userId;
    const role = req.user.role;

    let meetings = [];
    if (role === 'ADMIN' || role === 'DEVELOPER') {
      meetings = await query(
        `SELECT m.*, u.id as emp_id, u.fullName as emp_fullName, u.email as emp_email
         FROM Meeting m
         LEFT JOIN \`User\` u ON m.employeeId = u.id
         ORDER BY m.scheduledAt DESC`,
        []
      );
    } else {
      const supervisees = await query(`SELECT id FROM \`User\` WHERE supervisorId = ?`, [userId]);
      const superviseeIds = supervisees.map(s => s.id);
      const params = [userId];
      let idClause = '';
      if (superviseeIds.length > 0) {
        idClause = `OR m.employeeId IN (${superviseeIds.map(() => '?').join(',')})`;
        params.push(...superviseeIds);
      }
      meetings = await query(
        `SELECT m.*, u.id as emp_id, u.fullName as emp_fullName, u.email as emp_email
         FROM Meeting m
         LEFT JOIN \`User\` u ON m.employeeId = u.id
         WHERE m.organizerId = ? ${idClause}
         ORDER BY m.scheduledAt DESC`,
        params
      );
    }

    const formatted = meetings.map(m => ({
      ...m,
      employee: m.emp_id ? { id: m.emp_id, fullName: m.emp_fullName, email: m.emp_email } : null
    }));

    res.json({ meetings: formatted });
  } catch (error) {
    console.error('getMeetings error:', error);
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
}

export async function scheduleMeeting(req, res) {
  try {
    const { employeeId, meetingType, scheduledAt } = req.body;
    const supervisorId = req.user.userId;

    const employee = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [employeeId]);
    if (!employee || employee.role !== 'EMPLOYEE') {
      return res.status(400).json({ error: 'Invalid employee ID' });
    }

    if (req.user.role !== 'ADMIN' && req.user.role !== 'DEVELOPER' && employee.supervisorId !== supervisorId) {
      return res.status(403).json({ error: 'Access denied: not your supervisee' });
    }

    const id = crypto.randomUUID ? crypto.randomUUID() : `mtg-${Date.now()}`;
    await query(
      `INSERT INTO Meeting (id, employeeId, organizerId, meetingType, scheduledAt, status) VALUES (?, ?, ?, ?, ?, 'SCHEDULED')`,
      [id, employeeId, supervisorId, meetingType, new Date(scheduledAt)]
    );

    const meeting = await queryOne(`SELECT * FROM Meeting WHERE id = ?`, [id]);

    // Send email notification to employee if their email notifications are enabled
    try {
      const empSettings = await queryOne(`SELECT emailNotifications FROM UserSettings WHERE userId = ?`, [employeeId]);
      if (!empSettings || (empSettings.emailNotifications !== false && empSettings.emailNotifications !== 0)) {
        const supervisorUser = await queryOne(`SELECT fullName FROM \`User\` WHERE id = ?`, [supervisorId]);
        const typeRecord = await queryOne(`SELECT label FROM CustomMeetingType WHERE code = ?`, [meetingType]);
        sendMeetingScheduledEmail({
          to: employee.email,
          employeeName: employee.fullName,
          meetingTypeLabel: typeRecord?.label || meetingType,
          scheduledAt,
          supervisorName: supervisorUser?.fullName || 'Your Supervisor'
        }).catch(err => console.warn('[supervisor] failed to dispatch meeting scheduled email:', err.message));
      }
    } catch (e) {
      console.warn('[supervisor] email notification check error:', e.message);
    }

    res.status(201).json({
      meeting: {
        ...meeting,
        employee: { fullName: employee.fullName, email: employee.email }
      }
    });
  } catch (error) {
    console.error('scheduleMeeting error:', error);
    res.status(500).json({ error: 'Failed to schedule meeting' });
  }
}

export async function completeMeeting(req, res) {
  try {
    const { id } = req.params;
    const meeting = await queryOne(`SELECT * FROM Meeting WHERE id = ?`, [id]);
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

    const canModify = await canUserModifyMeeting(meeting, req.user);
    if (!canModify) return res.status(403).json({ error: 'Access denied: you are not authorized to update this meeting' });

    await query(`UPDATE Meeting SET completedAt = NOW(), status = 'COMPLETED' WHERE id = ?`, [id]);
    await checkAndAdvancePhase(meeting.employeeId);

    const updated = await queryOne(`SELECT * FROM Meeting WHERE id = ?`, [id]);
    res.json({ meeting: updated });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to complete meeting' });
  }
}

export async function missMeeting(req, res) {
  try {
    const { id } = req.params;
    const meeting = await queryOne(`SELECT * FROM Meeting WHERE id = ?`, [id]);
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

    const canModify = await canUserModifyMeeting(meeting, req.user);
    if (!canModify) return res.status(403).json({ error: 'Access denied: you are not authorized to update this meeting' });

    await query(`UPDATE Meeting SET status = 'MISSED', completedAt = NULL WHERE id = ?`, [id]);
    const updated = await queryOne(`SELECT * FROM Meeting WHERE id = ?`, [id]);
    res.json({ meeting: updated });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to mark meeting as missed' });
  }
}

export async function postponeMeeting(req, res) {
  try {
    const { id } = req.params;
    const { scheduledAt } = req.body;
    if (!scheduledAt) return res.status(400).json({ error: 'New scheduledAt date is required' });

    const meeting = await queryOne(`SELECT * FROM Meeting WHERE id = ?`, [id]);
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' });

    const canModify = await canUserModifyMeeting(meeting, req.user);
    if (!canModify) return res.status(403).json({ error: 'Access denied: you are not authorized to update this meeting' });

    await query(`UPDATE Meeting SET scheduledAt = ?, status = 'POSTPONED', completedAt = NULL WHERE id = ?`, [new Date(scheduledAt), id]);
    const updated = await queryOne(`SELECT * FROM Meeting WHERE id = ?`, [id]);

    // Send email notification to employee about rescheduled meeting
    try {
      const empSettings = await queryOne(`SELECT emailNotifications FROM UserSettings WHERE userId = ?`, [meeting.employeeId]);
      if (!empSettings || (empSettings.emailNotifications !== false && empSettings.emailNotifications !== 0)) {
        const empUser = await queryOne(`SELECT fullName, email FROM \`User\` WHERE id = ?`, [meeting.employeeId]);
        const supervisorUser = await queryOne(`SELECT fullName FROM \`User\` WHERE id = ?`, [req.user.userId]);
        const typeRecord = await queryOne(`SELECT label FROM CustomMeetingType WHERE code = ?`, [meeting.meetingType]);
        if (empUser) {
          sendMeetingPostponedEmail({
            to: empUser.email,
            employeeName: empUser.fullName,
            meetingTypeLabel: typeRecord?.label || meeting.meetingType,
            scheduledAt,
            supervisorName: supervisorUser?.fullName || 'Your Supervisor'
          }).catch(err => console.warn('[supervisor] failed to dispatch meeting postponed email:', err.message));
        }
      }
    } catch (e) {
      console.warn('[supervisor] email notification check error:', e.message);
    }

    res.json({ meeting: updated });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to postpone meeting' });
  }
}

export async function getSupervisorNotifications(req, res) {
  try {
    const supervisorId = req.user.userId;
    const userRole = req.user.role;
    const isFullAccess = userRole === 'ADMIN' || userRole === 'DEVELOPER';

    const supervisees = await query(
      `SELECT id, fullName FROM \`User\` WHERE role = 'EMPLOYEE' ${isFullAccess ? '' : 'AND supervisorId = ?'}`,
      isFullAccess ? [] : [supervisorId]
    );

    if (supervisees.length === 0) return res.json({ notifications: [] });

    const superviseeIds = supervisees.map(s => s.id);
    const placeholders = superviseeIds.map(() => '?').join(',');
    const superviseeMap = {};
    supervisees.forEach(s => { superviseeMap[s.id] = s.fullName; });

    const [submissions, quizSubmissions, moduleProgress] = await Promise.all([
      query(
        `SELECT rs.*, r.title as reqTitle
         FROM RequirementSubmission rs
         LEFT JOIN Requirement r ON rs.requirementId = r.id
         WHERE rs.userId IN (${placeholders})
         ORDER BY rs.submittedAt DESC LIMIT 15`,
        superviseeIds
      ),
      query(
        `SELECT qs.*, q.title as quizTitle
         FROM QuizSubmission qs
         LEFT JOIN Quiz q ON qs.quizId = q.id
         WHERE qs.userId IN (${placeholders})
         ORDER BY qs.submittedAt DESC LIMIT 15`,
        superviseeIds
      ),
      query(
        `SELECT ump.*, om.title as moduleTitle
         FROM UserModuleProgress ump
         LEFT JOIN OnboardingModule om ON ump.moduleId = om.id
         WHERE ump.userId IN (${placeholders}) AND ump.status = 'COMPLETED'
         ORDER BY ump.completedAt DESC LIMIT 15`,
        superviseeIds
      )
    ]);

    const list = [];

    submissions.forEach(sub => {
      if (sub.submittedAt) {
        list.push({
          text: `${superviseeMap[sub.userId]} uploaded a document: "${sub.reqTitle || 'Requirement'}"`,
          time: new Date(sub.submittedAt).toLocaleString(),
          rawTime: new Date(sub.submittedAt),
          urgent: sub.status === 'PENDING'
        });
      }
    });

    quizSubmissions.forEach(sub => {
      if (sub.submittedAt) {
        list.push({
          text: `${superviseeMap[sub.userId]} completed the quiz: "${sub.quizTitle || 'Orientation Quiz'}" (Score: ${sub.score}%, ${sub.passed ? 'PASSED' : 'FAILED'})`,
          time: new Date(sub.submittedAt).toLocaleString(),
          rawTime: new Date(sub.submittedAt),
          urgent: false
        });
      }
    });

    moduleProgress.forEach(prog => {
      if (prog.completedAt) {
        list.push({
          text: `${superviseeMap[prog.userId]} completed onboarding module: "${prog.moduleTitle || 'Module'}"`,
          time: new Date(prog.completedAt).toLocaleString(),
          rawTime: new Date(prog.completedAt),
          urgent: false
        });
      }
    });

    const sorted = list
      .sort((a, b) => b.rawTime - a.rawTime)
      .slice(0, 20)
      .map(n => ({ text: n.text, time: n.time, urgent: n.urgent }));

    res.json({ notifications: sorted });
  } catch (error) {
    console.error('getSupervisorNotifications error:', error);
    res.status(500).json({ error: 'Failed to fetch supervisor notifications' });
  }
}

export async function reviewSuperviseeSubmission(req, res) {
  try {
    const { id } = req.params;
    const { status, feedback } = req.body;
    const userRole = req.user.role;

    if (!status || !['APPROVED', 'REJECTED_NEEDS_REVISION'].includes(status)) {
      return res.status(400).json({ error: 'Valid status (APPROVED or REJECTED_NEEDS_REVISION) is required' });
    }

    // Document approval is an Admin-only responsibility. Supervisors keep
    // read-only visibility of their mentees' progress but cannot decide
    // approvals — see the admin endpoint PATCH /api/admin/submissions/:id.
    if (userRole === 'SUPERVISOR') {
      return res.status(403).json({
        error: 'Only administrators can approve or reject document requirements. You can still view your mentee’s progress.'
      });
    }

    const submission = await queryOne(
      `SELECT rs.*, u.supervisorId FROM RequirementSubmission rs LEFT JOIN \`User\` u ON rs.userId = u.id WHERE rs.id = ?`,
      [id]
    );

    if (!submission) return res.status(404).json({ error: 'Submission not found' });
    if (userRole !== 'ADMIN' && userRole !== 'DEVELOPER') {
      return res.status(403).json({ error: 'Access denied: administrator role required' });
    }


    await query(
      `UPDATE RequirementSubmission SET status = ?, feedback = ?, reviewedAt = NOW() WHERE id = ?`,
      [status, feedback || null, id]
    );

    await checkAndAdvancePhase(submission.userId);
    const updated = await queryOne(`SELECT * FROM RequirementSubmission WHERE id = ?`, [id]);
    res.json({ submission: updated });
  } catch (error) {
    console.error('reviewSuperviseeSubmission error:', error);
    res.status(500).json({ error: 'Failed to review requirement submission' });
  }
}

export async function getMeetingTypes(req, res) {
  try {
    const meetingTypes = await query(`SELECT * FROM CustomMeetingType ORDER BY isSystem DESC, createdAt ASC`);
    res.json({ meetingTypes });
  } catch (error) {
    console.error('supervisor getMeetingTypes error:', error);
    res.status(500).json({ error: 'Failed to retrieve meeting types' });
  }
}

export async function createMeetingType(req, res) {
  try {
    const { label } = req.body;
    if (!label || !label.trim()) {
      return res.status(400).json({ error: 'Meeting type label is required' });
    }
    const cleanLabel = label.trim();
    let code = cleanLabel.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 45);
    if (!code) code = 'CUSTOM_MEETING';
    const existing = await queryOne(`SELECT id FROM CustomMeetingType WHERE code = ?`, [code]);
    if (existing) {
      code = `${code}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    }
    const id = genId();
    await query(
      `INSERT INTO CustomMeetingType (id, code, label, isSystem) VALUES (?, ?, ?, false)`,
      [id, code, cleanLabel]
    );
    const meetingType = await queryOne(`SELECT * FROM CustomMeetingType WHERE id = ?`, [id]);
    res.status(201).json({ meetingType });
  } catch (error) {
    console.error('supervisor createMeetingType error:', error);
    res.status(500).json({ error: 'Failed to create meeting type', detail: error.message });
  }
}

export async function deleteMeetingType(req, res) {
  try {
    const { id } = req.params;
    const existing = await queryOne(`SELECT * FROM CustomMeetingType WHERE id = ?`, [id]);
    if (!existing) return res.status(404).json({ error: 'Meeting type not found' });
    if (existing.isSystem) return res.status(400).json({ error: 'Cannot delete default system meeting type' });

    await query(`DELETE FROM CustomMeetingType WHERE id = ?`, [id]);
    res.json({ success: true });
  } catch (error) {
    console.error('supervisor deleteMeetingType error:', error);
    res.status(500).json({ error: 'Failed to delete meeting type' });
  }
}

export async function getSupervisorLearningVideos(req, res) {
  try {
    const videos = await query(`SELECT * FROM SupervisorLearningVideo ORDER BY \`order\` ASC, createdAt ASC`);
    res.json({ videos });
  } catch (error) {
    console.error('getSupervisorLearningVideos error:', error);
    res.status(500).json({ error: 'Failed to retrieve learning videos' });
  }
}

export async function createSupervisorLearningVideo(req, res) {
  try {
    const { title, description, videoUrl, order, category } = req.body;
    if (!title || !videoUrl) {
      return res.status(400).json({ error: 'Title and Video URL are required' });
    }
    const id = genId();
    await query(
      `INSERT INTO SupervisorLearningVideo (id, title, description, videoUrl, category, \`order\`) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, title.trim(), description || '', videoUrl.trim(), category || 'Coaching & Mentoring', Number(order) || 0]
    );
    const video = await queryOne(`SELECT * FROM SupervisorLearningVideo WHERE id = ?`, [id]);
    res.status(201).json({ video });
  } catch (error) {
    console.error('createSupervisorLearningVideo error:', error);
    res.status(500).json({ error: 'Failed to add learning video' });
  }
}

export async function deleteSupervisorLearningVideo(req, res) {
  try {
    const { id } = req.params;
    await query(`DELETE FROM SupervisorLearningVideo WHERE id = ?`, [id]);
    res.json({ success: true });
  } catch (error) {
    console.error('deleteSupervisorLearningVideo error:', error);
    res.status(500).json({ error: 'Failed to delete learning video' });
  }
}