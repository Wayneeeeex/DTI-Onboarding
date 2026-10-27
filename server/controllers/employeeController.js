import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { query, queryOne, genId } from '../utils/db.js';
import { parsePaging } from '../utils/paging.js';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';
import { checkAndAdvancePhase, matchesMeetingType, MEETING_LABELS } from '../services/phaseAdvancement.js';
import { buildCompletedDateResolver } from '../services/criterionCompletion.js';
import { ownsUpload } from '../services/fileAccess.js';
import { quizForEmployee, gradeQuiz } from '../services/quizGrading.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function updateProfile(req, res) {
  try {
    const userId = req.user.userId;
    // Only the display name is self-service. `division` is an HR fact set by an
    // administrator in Users & Assignments, and `officeLocation` is unused by
    // the single-office deployment -- both were previously writable from here,
    // which let a user overwrite their own division.
    const { fullName } = req.body;

    const trimmed = typeof fullName === 'string' ? fullName.trim() : '';
    if (fullName !== undefined && !trimmed) {
      return res.status(400).json({ error: 'Full name cannot be empty' });
    }
    if (trimmed) {
      await query('UPDATE `User` SET fullName = ? WHERE id = ?', [trimmed, userId]);
    }

    // Explicit column list: `SELECT *` would return passwordHash to the client,
    // and the caller merges this straight into the frontend user object.
    const user = await queryOne(
      `SELECT id, fullName, email, employeeId, role, division, startDate FROM \`User\` WHERE id = ?`,
      [userId]
    );
    res.json({ user });
  } catch (error) {
    console.error('updateProfile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
}

export async function getOnboardingKit(req, res) {
  try {
    const userId = req.user.userId;
    const kitFiles = await query(`SELECT * FROM OnboardingKitFile WHERE userId = ? ORDER BY createdAt DESC`, [userId]);
    res.json({ kitFiles });
  } catch (error) {
    console.error('getOnboardingKit error:', error);
    res.status(500).json({ error: 'Failed to fetch onboarding kit' });
  }
}

export async function getChecklist(req, res) {
  try {
    const userId = req.user.userId;

    const employee = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [userId]);
    if (!employee) return res.status(404).json({ error: 'Employee not found' });

    // Re-evaluate on read: criteria can become satisfied without any write of
    // ours (admin edits a criterion, a row is fixed directly), and the
    // employee would otherwise stay in a met-but-not-advanced phase forever.
    // Runs before the reads below so the response reflects the new phase.
    await checkAndAdvancePhase(userId);

    const record = await queryOne(`SELECT r.*, p.name as phaseName FROM OnboardingRecord r LEFT JOIN Phase p ON r.phaseId = p.id WHERE r.userId = ?`, [userId]);

    const phases = await query(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC`, []);
    const phaseIds = phases.map(p => p.id);

    const [allRequirements, allCriteria, submissions, milestones, meetings, journalRows, completedModules, allModules, latestJournal] = await Promise.all([
      phaseIds.length ? query(`SELECT r.*, m.type as moduleType FROM Requirement r LEFT JOIN OnboardingModule m ON r.moduleId = m.id WHERE r.isArchived = false AND r.phaseId IN (${phaseIds.map(() => '?').join(',')}) ORDER BY r.\`order\` ASC`, phaseIds) : [],
      phaseIds.length ? query(`SELECT * FROM PhaseCriterion WHERE phaseId IN (${phaseIds.map(() => '?').join(',')})`, phaseIds) : [],
      query(`SELECT * FROM RequirementSubmission WHERE userId = ?`, [userId]),
      query(`SELECT * FROM Milestone WHERE userId = ?`, [userId]),
      query(`SELECT * FROM Meeting WHERE employeeId = ?`, [userId]),
      query(`SELECT COUNT(*) as cnt FROM JournalEntry WHERE userId = ?`, [userId]),
      query(`SELECT moduleId, completedAt FROM UserModuleProgress WHERE userId = ? AND status = 'COMPLETED'`, [userId]),
      query(`SELECT id, title, type FROM OnboardingModule WHERE isArchived = false`, []),
      // For JOURNAL_MIN_COUNT criteria: date the count threshold was reached.
      query(`SELECT MAX(createdAt) as latest FROM JournalEntry WHERE userId = ?`, [userId])
    ]);

    const journalCount = journalRows[0]?.cnt || 0;
    const completedModuleIds = new Set((completedModules || []).map(r => r.moduleId));
    const moduleMap = {};
    (allModules || []).forEach(m => { moduleMap[m.id] = m; });
    const requirementMap = {};
    (allRequirements || []).forEach(r => { requirementMap[r.id] = r; });
    const approvedSubs = submissions.filter(s => s.status === 'APPROVED');
    const completedMeetings = meetings.filter(m => m.completedAt !== null || m.status === 'COMPLETED');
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
          id: req.id, title: req.title, type: req.type, moduleId: req.moduleId,
          moduleType: req.moduleType || null,
          status: sub ? sub.status : 'NOT_STARTED',
          feedback: sub?.feedback || null, filePath: sub?.filePath || null,
          submittedAt: sub?.submittedAt || null, reviewedAt: sub?.reviewedAt || null
        };
      });

      const criteriaStatus = phaseCriteria.map(crit => {
        let isMet = false, details = '', orphan = false;
        switch (crit.type) {
          case 'REQUIREMENT_APPROVED': {
            const req = requirementMap[crit.targetRef];
            orphan = !req;
            isMet = approvedSubs.some(s => s.requirementId === crit.targetRef);
            details = req ? `Req: ${req.title}` : `Req: ${crit.targetRef} (no matching requirement — please contact your admin)`;
            break;
          }
          case 'MILESTONE_COMPLETED': isMet = milestones.some(ms => ms.type === crit.targetRef && ms.completedAt !== null); details = `Milestone: ${crit.targetRef}`; break;
          case 'MEETING_COMPLETED': isMet = completedMeetings.some(m => matchesMeetingType(m.meetingType, crit.targetRef)); details = `Meeting: ${MEETING_LABELS[crit.targetRef] || String(crit.targetRef).replace(/_/g, ' ')}`; break;
          case 'JOURNAL_MIN_COUNT': isMet = journalCount >= (crit.minCount || 0); details = `Journals: ${journalCount}/${crit.minCount}`; break;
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
        id: phase.id, name: phase.name, description: phase.description, order: phase.order,
        requirements: requirementsStatus, criteria: criteriaStatus,
        completedReqs: requirementsStatus.filter(r => r.status === 'APPROVED').length,
        totalReqs: requirementsStatus.length,
        completedCrits: criteriaStatus.filter(c => c.isMet).length,
        totalCrits: criteriaStatus.length,
        isCurrent: (record?.phaseId || phases[0]?.id) === phase.id
      };
    });

    res.json({
      employee: { id: employee.id, fullName: employee.fullName, email: employee.email, employeeId: employee.employeeId, division: employee.division, currentPhase: record?.phaseName || 'PREPARATION' },
      checklist: formattedPhases
    });
  } catch (error) {
    console.error('getChecklist error:', error);
    res.status(500).json({ error: 'Failed to fetch checklist details' });
  }
}

export async function generateRequirementUploadUrl(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { fileName } = req.body;
    if (!fileName) return res.status(400).json({ error: 'fileName is required' });
    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `requirements/${userId}/${id}/${Date.now()}_${safeFileName}`;
    if (!supabaseAdmin) return res.json({ fallback: true, path: filePath });
    const { data, error } = await supabaseAdmin.storage.from('onboarding').createSignedUploadUrl(filePath);
    if (error || !data?.signedUrl) return res.json({ fallback: true, path: filePath });
    res.json({ uploadUrl: data.signedUrl, path: filePath });
  } catch (error) {
    res.json({ fallback: true });
  }
}

export async function uploadRequirementFile(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { fileName, fileData } = req.body;
    if (!fileName || !fileData) return res.status(400).json({ error: 'fileName and fileData (base64) are required' });
    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const relDir = path.join('uploads', 'requirements');
    const fullDir = path.join(__dirname, '../../public', relDir);
    await fs.promises.mkdir(fullDir, { recursive: true });
    const filenameWithTimestamp = `${userId}_${id}_${Date.now()}_${safeFileName}`;
    const fullPath = path.join(fullDir, filenameWithTimestamp);
    const base64Data = fileData.replace(/^data:[^;]+;base64,/, '');
    await fs.promises.writeFile(fullPath, base64Data, 'base64');
    const filePath = `/uploads/requirements/${filenameWithTimestamp}`;
    // Upsert submission
    const existing = await queryOne(`SELECT id FROM RequirementSubmission WHERE requirementId = ? AND userId = ?`, [id, userId]);
    if (existing) {
      await query(`UPDATE RequirementSubmission SET status='PENDING', filePath=?, feedback=NULL, submittedAt=NOW() WHERE id=?`, [filePath, existing.id]);
    } else {
      const subId = genId();
      await query(`INSERT INTO RequirementSubmission (id, requirementId, userId, status, filePath, submittedAt) VALUES (?,?,?, 'PENDING',?,NOW())`, [subId, id, userId, filePath]);
    }
    const submission = await queryOne(`SELECT * FROM RequirementSubmission WHERE requirementId=? AND userId=?`, [id, userId]);
    res.json({ message: 'File uploaded and submitted successfully', path: filePath, submission });
  } catch (error) {
    console.error('uploadRequirementFile error:', error);
    res.status(500).json({ error: error.message || 'Failed to upload file' });
  }
}

export async function submitRequirement(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { filePath } = req.body;
    if (!filePath) return res.status(400).json({ error: 'filePath is required' });
    if (!ownsUpload(filePath, userId, id)) {
      return res.status(403).json({ error: 'The file must belong to your requirement upload' });
    }
    const existing = await queryOne(`SELECT id FROM RequirementSubmission WHERE requirementId=? AND userId=?`, [id, userId]);
    if (existing) {
      await query(`UPDATE RequirementSubmission SET status='PENDING', filePath=?, feedback=NULL, submittedAt=NOW() WHERE id=?`, [filePath, existing.id]);
    } else {
      const subId = genId();
      await query(`INSERT INTO RequirementSubmission (id, requirementId, userId, status, filePath, submittedAt) VALUES (?,?,?, 'PENDING',?,NOW())`, [subId, id, userId, filePath]);
    }
    const submission = await queryOne(`SELECT * FROM RequirementSubmission WHERE requirementId=? AND userId=?`, [id, userId]);
    await checkAndAdvancePhase(userId);
    res.json({ submission });
  } catch (error) {
    console.error('submitRequirement error:', error);
    res.status(500).json({ error: 'Failed to submit requirement' });
  }
}

export async function submitJournal(req, res) {
  try {
    const userId = req.user.userId;
    const { content, phaseId } = req.body;
    if (!content) return res.status(400).json({ error: 'content is required' });
    let resolvedPhaseId = phaseId;
    if (!resolvedPhaseId) {
      const record = await queryOne(`SELECT phaseId FROM OnboardingRecord WHERE userId=?`, [userId]);
      if (!record?.phaseId) return res.status(400).json({ error: 'Employee is not placed in any phase currently.' });
      resolvedPhaseId = record.phaseId;
    }
    const jId = genId();
    await query(`INSERT INTO JournalEntry (id, userId, content, phaseId, createdAt) VALUES (?,?,?,?,NOW())`, [jId, userId, content, resolvedPhaseId]);
    const journal = await queryOne(`SELECT j.*, p.name as phaseName FROM JournalEntry j LEFT JOIN Phase p ON j.phaseId=p.id WHERE j.userId=? ORDER BY j.createdAt DESC LIMIT 1`, [userId]);
    await checkAndAdvancePhase(userId);
    res.status(201).json({ journal });
  } catch (error) {
    console.error('submitJournal error:', error);
    res.status(500).json({ error: 'Failed to submit journal entry' });
  }
}

export async function getJournals(req, res) {
  try {
    const userId = req.user.userId;
    const journals = await query(
      `SELECT j.*, p.name as phaseName FROM JournalEntry j LEFT JOIN Phase p ON j.phaseId=p.id WHERE j.userId=? ORDER BY j.createdAt DESC`,
      [userId]
    );
    const formatted = journals.map(j => ({ ...j, phase: j.phaseName ? { name: j.phaseName } : null }));
    res.json({ journals: formatted });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch journals' });
  }
}

const DEFAULT_QUIZ = {
  title: "DTI Region XI General Orientation Quiz",
  questions: [
    { question: "What is DTI Region XI's primary focus?", options: ["Promoting trade, industry, and investment in Davao Region","Agricultural exports regulation","Public works development","Tourism marketing only"], answerIndex: 0 },
    { question: "Which office is responsible for processing business name registration certificates?", options: ["DTI Consumer Protection Division","Securities and Exchange Commission (SEC)","DTI Provincial Offices / Negosyo Centers","Bureau of Internal Revenue"], answerIndex: 2 },
    { question: "What does the 'Kapatid Mentor ME' program aim to accomplish?", options: ["Assist micro and small enterprises scale up through coaching","Provide agricultural subsidies","Issue business loans directly","Provide student grants"], answerIndex: 0 }
  ]
};

export async function getQuiz(req, res) {
  try {
    const { id } = req.params;
    const mod = await queryOne(`SELECT * FROM OnboardingModule WHERE id=? AND type='QUIZ' AND isArchived=false`, [id]);
    if (!mod) return res.status(404).json({ error: 'Quiz module not found' });
    if (mod.openAt && new Date() < new Date(mod.openAt)) {
      return res.status(403).json({ error: 'This quiz is not open yet' });
    }
    const quiz = await queryOne(`SELECT * FROM Quiz WHERE id=?`, [id]);
    res.json({ quiz: quizForEmployee(quiz || { id, ...DEFAULT_QUIZ }) });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch quiz details' });
  }
}

export async function submitQuiz(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { answers } = req.body;
    const mod = await queryOne(`SELECT * FROM OnboardingModule WHERE id=? AND type='QUIZ' AND isArchived=false`, [id]);
    if (!mod) return res.status(404).json({ error: 'Quiz module not found' });
    if (mod.openAt && new Date() < new Date(mod.openAt)) {
      return res.status(403).json({ error: 'This quiz is not open yet' });
    }

    const quiz = await queryOne(`SELECT * FROM Quiz WHERE id=?`, [id]);
    const questions = quiz ? (typeof quiz.questions === 'string' ? JSON.parse(quiz.questions) : quiz.questions) : DEFAULT_QUIZ.questions;
    let result;
    try {
      result = gradeQuiz(questions, answers);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    const { correct, total, score, passed } = result;

    if (!quiz) {
      await query(`INSERT INTO Quiz (id, title, questions) VALUES (?,?,?)`, [id, DEFAULT_QUIZ.title, JSON.stringify(questions)]);
    }

    const quizSubId = genId();
    await query(`INSERT INTO QuizSubmission (id, quizId, userId, score, passed, answers, submittedAt) VALUES (?,?,?,?,?,?,NOW())`,
      [quizSubId, id, userId, score, passed, JSON.stringify(answers)]);
    const submission = await queryOne(`SELECT * FROM QuizSubmission WHERE id=?`, [quizSubId]);

    if (passed) {
      const existing = await queryOne(`SELECT id FROM UserModuleProgress WHERE userId=? AND moduleId=?`, [userId, id]);
      if (existing) {
        await query(`UPDATE UserModuleProgress SET status='COMPLETED', completedAt=NOW() WHERE id=?`, [existing.id]);
      } else {
        const progId = genId();
        await query(`INSERT INTO UserModuleProgress (id, userId, moduleId, status, startedAt, completedAt) VALUES (?,?,?,'COMPLETED',NOW(),NOW())`, [progId, userId, id]);
      }
      const reqLink = await queryOne(`SELECT * FROM Requirement WHERE moduleId=? AND type='MODULE_COMPLETION' AND isArchived=false LIMIT 1`, [id]);
      if (reqLink) {
        const ex = await queryOne(`SELECT id FROM RequirementSubmission WHERE requirementId=? AND userId=?`, [reqLink.id, userId]);
        if (ex) {
          await query(`UPDATE RequirementSubmission SET status='APPROVED', reviewedAt=NOW(), feedback='Auto-approved upon quiz completion' WHERE id=?`, [ex.id]);
        } else {
          const reqSubId = genId();
          await query(`INSERT INTO RequirementSubmission (id, requirementId, userId, status, reviewedAt, feedback) VALUES (?,?,?,'APPROVED',NOW(),'Auto-approved upon quiz completion')`, [reqSubId, reqLink.id, userId]);
        }
      }
    }
    await checkAndAdvancePhase(userId);
    res.status(201).json({ submission, correct, total });
  } catch (error) {
    console.error('submitQuiz error:', error.message);
    res.status(500).json({ error: 'Failed to submit quiz score', detail: error.message });
  }
}

export async function requestTraining(req, res) {
  try {
    const userId = req.user.userId;
    const { title } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ error: 'Training title is required' });
    const userExists = await queryOne(`SELECT id FROM \`User\` WHERE id=?`, [userId]);
    if (!userExists) return res.status(404).json({ error: 'User profile not found.' });
    const trId = genId();
    await query(`INSERT INTO TrainingRecord (id, userId, title, status, requestedAt) VALUES (?,?,?,?,NOW())`, [trId, userId, title.trim(), 'REQUESTED']);
    const training = await queryOne(`SELECT * FROM TrainingRecord WHERE userId=? ORDER BY requestedAt DESC LIMIT 1`, [userId]);
    res.status(201).json({ training });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to request training' });
  }
}

export async function getTrainings(req, res) {
  try {
    const userId = req.user.userId;
    const trainings = await query(`SELECT * FROM TrainingRecord WHERE userId=? ORDER BY requestedAt DESC`, [userId]);
    res.json({ trainings });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to fetch trainings' });
  }
}

export async function getMeetings(req, res) {
  try {
    const userId = req.user.userId;
    const orderBy = ` ORDER BY m.scheduledAt DESC`;

    // OPT-IN PAGINATION (?page) — see utils/paging.js. Calendar and dashboard
    // consumers fetch the full history (no param); the meetings page pages in.
    const paging = parsePaging(req);
    let meetings;
    let meta = {};
    if (paging.hasPageParam) {
      const countRow = await queryOne(
        `SELECT COUNT(*) AS total FROM Meeting WHERE employeeId=?`, [userId]);
      const total = Number(countRow?.total ?? 0);
      meetings = await query(
        `SELECT m.*, u.fullName as organizerName, u.email as organizerEmail FROM Meeting m LEFT JOIN \`User\` u ON m.organizerId=u.id WHERE m.employeeId=?${orderBy} LIMIT ${paging.pageSize} OFFSET ${paging.offset}`,
        [userId]
      );
      meta = { page: paging.page, pageSize: paging.pageSize, total, hasMore: paging.page * paging.pageSize < total };
    } else {
      meetings = await query(
        `SELECT m.*, u.fullName as organizerName, u.email as organizerEmail FROM Meeting m LEFT JOIN \`User\` u ON m.organizerId=u.id WHERE m.employeeId=?${orderBy}`,
        [userId]
      );
    }
    const formatted = meetings.map(m => ({ ...m, organizer: { fullName: m.organizerName, email: m.organizerEmail } }));
    res.json({ meetings: formatted, ...meta });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
}

export async function updateMeetingNotes(req, res) {
  try {
    const userId = req.user.userId;
    const { id } = req.params;
    const { notes } = req.body;
    const meeting = await queryOne(`SELECT * FROM Meeting WHERE id=?`, [id]);
    if (!meeting) return res.status(404).json({ error: 'Meeting not found' });
    const isParticipant = meeting.employeeId === userId || meeting.organizerId === userId;
    const isDeveloper = req.user.role === 'DEVELOPER';
    if (!isParticipant && !isDeveloper) return res.status(403).json({ error: 'Forbidden' });
    await query(`UPDATE Meeting SET notes=? WHERE id=?`, [notes, id]);
    const updated = await queryOne(`SELECT * FROM Meeting WHERE id=?`, [id]);
    res.json({ meeting: updated });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update meeting notes' });
  }
}

export async function getPeerPartner(req, res) {
  try {
    const userId = req.user.userId;
    const user = await queryOne(`SELECT peerPartnerId FROM \`User\` WHERE id=?`, [userId]);
    if (!user?.peerPartnerId) return res.json({ peerPartner: null });
    const peerPartner = await queryOne(`SELECT id, fullName, email, division FROM \`User\` WHERE id=?`, [user.peerPartnerId]);
    res.json({ peerPartner });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch peer partner details' });
  }
}

export async function qaReset(req, res) {
  try {
    const userId = req.user.userId;
    await query(`DELETE FROM RequirementSubmission WHERE userId=?`, [userId]);
    await query(`DELETE FROM Meeting WHERE employeeId=?`, [userId]);
    await query(`DELETE FROM JournalEntry WHERE userId=?`, [userId]);
    await query(`DELETE FROM QuizSubmission WHERE userId=?`, [userId]);
    await query(`DELETE FROM TrainingRecord WHERE userId=?`, [userId]);
    await query(`DELETE FROM Milestone WHERE userId=?`, [userId]);
    await query(`DELETE FROM UserModuleProgress WHERE userId=?`, [userId]);
    const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived=false ORDER BY \`order\` ASC LIMIT 1`, []);
    if (firstPhase) {
      const existing = await queryOne(`SELECT id FROM OnboardingRecord WHERE userId=?`, [userId]);
      if (existing) {
        await query(`UPDATE OnboardingRecord SET phaseId=?, completedAt=NULL WHERE userId=?`, [firstPhase.id, userId]);
      } else {
        const recId = genId();
        await query(`INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?,?,?,NOW(),false)`, [recId, userId, firstPhase.id]);
      }
    }
    res.json({ success: true, message: 'Onboarding progress successfully reset' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to reset progress' });
  }
}

export async function qaCompletePhase(req, res) {
  try {
    const userId = req.user.userId;
    const { phaseName } = req.body;
    const user = await queryOne(`SELECT * FROM \`User\` WHERE id=?`, [userId]);
    let supervisorId = user.supervisorId;
    if (!supervisorId) {
      const admin = await queryOne(`SELECT id FROM \`User\` WHERE role='ADMIN' LIMIT 1`, []);
      supervisorId = admin?.id || userId;
    }

    const createMeeting = async (type) => {
      const mtgId = genId();
      await query(`INSERT INTO Meeting (id, employeeId, organizerId, meetingType, scheduledAt, completedAt, status) VALUES (?,?,?,?,NOW(),NOW(),'COMPLETED')`, [mtgId, userId, supervisorId, type]);
    };

    if (phaseName === 'PREPARATION') {
      const prepPhase = await queryOne(`SELECT id FROM Phase WHERE name='PREPARATION' LIMIT 1`, []);
      const prepReqs = prepPhase ? await query(`SELECT id FROM Requirement WHERE phaseId=? AND isArchived=false`, [prepPhase.id]) : [];
      for (const req of prepReqs) {
        const ex = await queryOne(`SELECT id FROM RequirementSubmission WHERE requirementId=? AND userId=?`, [req.id, userId]);
        if (ex) {
          await query(`UPDATE RequirementSubmission SET status='APPROVED', reviewedAt=NOW() WHERE id=?`, [ex.id]);
        } else {
          const subId = genId();
          await query(`INSERT INTO RequirementSubmission (id, requirementId, userId, status, submittedAt, reviewedAt) VALUES (?,?,?,'APPROVED',NOW(),NOW())`, [subId, req.id, userId]);
        }
      }
    } else if (phaseName === 'INTRODUCTION') {
      await createMeeting('ORIENTATION');
    } else if (phaseName === 'FIRST_MONTH') {
      await createMeeting('TARGET_SETTING');
      await createMeeting('COACHING_1MO');
    } else if (phaseName === 'DISCOVERY') {
      await createMeeting('COACHING_3MO');
      await createMeeting('COACHING_6MO');
      const phase = await queryOne(`SELECT id FROM Phase WHERE name='DISCOVERY' LIMIT 1`, []);
      const jId = genId();
      await query(`INSERT INTO JournalEntry (id, userId, content, phaseId, createdAt) VALUES (?,?,?,?,NOW())`, [jId, userId, 'QA Automated reflective log entry.', phase?.id || '']);
    } else if (phaseName === 'ENGAGEMENT') {
      await createMeeting('COACHING_1YR');
    }

    await checkAndAdvancePhase(userId);
    res.json({ success: true, message: `Successfully completed criteria for phase: ${phaseName}` });
  } catch (error) {
    res.status(500).json({ error: 'Failed to complete phase criteria' });
  }
}

export async function getHomepageConfig(req, res) {
  try {
    let config = await queryOne(`SELECT * FROM HomepageConfig LIMIT 1`, []);
    if (!config) {
      const cfgId = genId();
      await query(`INSERT INTO HomepageConfig (id, welcomeVideoUrl, tourVideoUrl, historyVideoUrl, hrisLink) VALUES (?, '','','','')`, [cfgId]);
      config = await queryOne(`SELECT * FROM HomepageConfig LIMIT 1`, []);
    }
    res.json({ config });
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve homepage config' });
  }
}

export async function qaCompleteModule(req, res) {
  try {
    const userId = req.user.userId;
    const allModules = await query(`SELECT * FROM OnboardingModule WHERE isArchived=false ORDER BY \`order\` ASC`, []);
    const completedProgress = await query(`SELECT moduleId FROM UserModuleProgress WHERE userId=? AND status='COMPLETED'`, [userId]);
    const completedIds = completedProgress.map(p => p.moduleId);
    const nextModule = allModules.find(m => !completedIds.includes(m.id));
    if (nextModule) {
      const ex = await queryOne(`SELECT id FROM UserModuleProgress WHERE userId=? AND moduleId=?`, [userId, nextModule.id]);
      if (ex) {
        await query(`UPDATE UserModuleProgress SET status='COMPLETED', completedAt=NOW() WHERE id=?`, [ex.id]);
      } else {
        const progId = genId();
        await query(`INSERT INTO UserModuleProgress (id, userId, moduleId, status, startedAt, completedAt) VALUES (?,?,?, 'COMPLETED',NOW(),NOW())`, [progId, userId, nextModule.id]);
      }
      res.json({ success: true, message: `Completed module: ${nextModule.title}` });
    } else {
      res.json({ success: true, message: 'All modules are already completed!' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to complete module' });
  }
}

export async function qaRejectRequirement(req, res) {
  try {
    const userId = req.user.userId;
    let firstReq = await queryOne(`SELECT * FROM Requirement WHERE isArchived=false ORDER BY \`order\` ASC LIMIT 1`, []);
    if (firstReq) {
      const ex = await queryOne(`SELECT id FROM RequirementSubmission WHERE requirementId=? AND userId=?`, [firstReq.id, userId]);
      if (ex) {
        await query(`UPDATE RequirementSubmission SET status='REJECTED_NEEDS_REVISION', feedback='QA Testing: Please revise this document.', reviewedAt=NOW() WHERE id=?`, [ex.id]);
      } else {
        const subId = genId();
        await query(`INSERT INTO RequirementSubmission (id, requirementId, userId, status, feedback, submittedAt, reviewedAt) VALUES (?,?,?,'REJECTED_NEEDS_REVISION','QA Testing: Please revise this document.',NOW(),NOW())`, [subId, firstReq.id, userId]);
      }
      res.json({ success: true, message: `Rejected requirement: ${firstReq.title}` });
    } else {
      res.status(400).json({ error: 'No requirement found to reject.' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to reject requirement' });
  }
}

export async function getCalendarEvents(req, res) {
  try {
    const userId = req.user.userId;
    const events = await query(
      'SELECT * FROM `CalendarEvent` WHERE userId = ? ORDER BY eventDate ASC',
      [userId]
    );
    res.json({ events });
  } catch (error) {
    console.error('getCalendarEvents error:', error);
    res.status(500).json({ error: 'Failed to fetch calendar events' });
  }
}

export async function createCalendarEvent(req, res) {
  try {
    const userId = req.user.userId;
    const { title, notes, eventDate, isImportant, reminderAt } = req.body;

    if (!title || !eventDate) {
      return res.status(400).json({ error: 'title and eventDate are required' });
    }

    const id = genId();
    await query(
      `INSERT INTO \`CalendarEvent\` (id, userId, title, notes, eventDate, isImportant, reminderAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, title.trim(), notes || null, eventDate, !!isImportant, reminderAt || null]
    );

    const event = await queryOne('SELECT * FROM `CalendarEvent` WHERE id = ?', [id]);
    res.status(201).json({ event });
  } catch (error) {
    console.error('createCalendarEvent error:', error);
    res.status(500).json({ error: 'Failed to create calendar event' });
  }
}

export async function deleteCalendarEvent(req, res) {
  try {
    const userId = req.user.userId;
    const { id } = req.params;

    const event = await queryOne('SELECT * FROM `CalendarEvent` WHERE id = ?', [id]);
    if (!event || event.userId !== userId) {
      return res.status(404).json({ error: 'Event not found' });
    }

    await query('DELETE FROM `CalendarEvent` WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (error) {
    console.error('deleteCalendarEvent error:', error);
    res.status(500).json({ error: 'Failed to delete calendar event' });
  }
}
