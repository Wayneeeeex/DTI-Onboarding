import { query, queryOne } from '../utils/db.js';
import bcrypt from 'bcryptjs';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';
import { checkAndAdvancePhase, matchesMeetingType, MEETING_LABELS } from '../services/phaseAdvancement.js';
import { ensureUserSettings } from '../services/userSettings.js';
import { buildCompletedDateResolver } from '../services/criterionCompletion.js';
import { resolveStartDate } from '../services/startDate.js';
import { sendWelcomeEmail, sendDocumentDecisionEmail } from '../services/emailService.js';
import { computeProgressForUsers } from '../services/progressService.js';
import crypto from 'crypto';
import { parsePaging } from '../utils/paging.js';

function genId() { return crypto.randomUUID(); }

const DTI_EMAIL_FORMAT = /^[A-Za-z0-9._%+-]+@dti\.gov\.ph$/;
const DTI_EMPLOYEE_ID_FORMAT = /^DTI-\d{4}-\d{4}$/;

// =============================================================================
// Users & Roles
// =============================================================================

// Accepts 'YYYY-MM-DD' from the admin date picker, a full ISO timestamp, or
// null/'' to clear. Returns a Date or null -- never an Invalid Date, which
// mysql2 would reject.
function parseStartDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const raw = String(value).trim();
  if (!raw) return null;
  // 'YYYY-MM-DD' -> local midnight, avoiding the UTC-shift that
  // new Date('YYYY-MM-DD') causes for users east of Greenwich.
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return new Date(Number(y), Number(m) - 1, Number(d));
  }
  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export async function createUser(req, res) {
  try {
    const { fullName, email, employeeId, password, role, supervisorId, division, startDate } = req.body;
    if (!DTI_EMAIL_FORMAT.test(String(email || '').trim())) {
      return res.status(400).json({ error: 'Email must be a valid DTI address in the format user@dti.gov.ph.' });
    }
    if (!DTI_EMPLOYEE_ID_FORMAT.test(String(employeeId || '').trim())) {
      return res.status(400).json({ error: 'Employee ID must follow the format (e.g. DTI-2024-0471).' });
    }
    const userExist = await queryOne(`SELECT id FROM \`User\` WHERE employeeId=?`, [employeeId]);
    if (userExist) return res.status(400).json({ error: 'Employee ID already in use.' });
    const emailExist = await queryOne(`SELECT id FROM \`User\` WHERE email=?`, [String(email || '').trim()]);
    if (emailExist) return res.status(400).json({ error: 'Email already registered.' });
    // Division is an HR fact shown on the employee's profile, and employees
    // cannot edit it themselves -- so it has to be captured at creation.
    if ((role || 'EMPLOYEE') === 'EMPLOYEE' && !division?.trim()) {
      return res.status(400).json({ error: 'Division is required when creating an employee.' });
    }
    // Temp password mirrors the UI fallback: the Employee ID, forcing a
    // proper change on first login.
    const tempPassword = password || employeeId;
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const id = genId();
    const parsedStart = parseStartDate(startDate);
    await query(
      `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, role, mustChangePassword, supervisorId, division, startDate, updatedAt) VALUES (?,?,?,?,?,?,true,?,?,?,NOW())`,
      [id, fullName, email, employeeId, passwordHash, role || 'EMPLOYEE', supervisorId || null, division || null, parsedStart]
    );
    const user = await queryOne(`SELECT id, fullName, email, role FROM \`User\` WHERE id=?`, [id]);
    if ((role || 'EMPLOYEE') === 'EMPLOYEE') {
      const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
      const recId = genId();
      // Anchor the onboarding journey on the official start date when HR
      // supplied one; milestone reminders count from this value.
      const journeyStart = parsedStart || new Date();
      await query(`INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?,?,?,?,false)`, [recId, id, firstPhase?.id || null, journeyStart]);
    }

    // Give every new account a settings row up front so the Settings panel is
    // always backed by a real record.
    await ensureUserSettings(id);

    // Trigger Account Creation Welcome Email
    sendWelcomeEmail({
      to: email,
      employeeName: fullName,
      username: email,
      password: tempPassword
    }).catch(err => console.error('[admin] Welcome email dispatch error:', err.message));

    res.status(201).json({ user });
  } catch (error) {
    console.error('createUser error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
}

export async function getMetrics(req, res) {
  try {
    const [
      [{ totalEmployees }],
      [{ totalSupervisors }],
      [{ totalModules }],
      [{ pendingTrainings }],
      employeeRecords
    ] = await Promise.all([
      query(`SELECT COUNT(*) as totalEmployees FROM \`User\` WHERE role='EMPLOYEE'`, []),
      query(`SELECT COUNT(*) as totalSupervisors FROM \`User\` WHERE role='SUPERVISOR'`, []),
      query(`SELECT COUNT(*) as totalModules FROM OnboardingModule WHERE isArchived=false`, []),
      query(`SELECT COUNT(*) as pendingTrainings FROM TrainingRecord WHERE status != 'ATTENDED'`, []),
      query(`SELECT u.id FROM \`User\` u JOIN OnboardingRecord r ON u.id = r.userId WHERE u.role = 'EMPLOYEE' AND r.isArchived = false`, [])
    ]);

    let avgCompletion = 0;
    if (employeeRecords.length > 0) {
      const empIds = employeeRecords.map(r => r.id);
      const progressMap = await computeProgressForUsers(empIds);
      const sum = empIds.reduce((acc, id) => acc + (progressMap.get(id)?.progressPercent || 0), 0);
      avgCompletion = Math.round(sum / empIds.length);
    }

    res.json({ metrics: { totalEmployees, totalSupervisors, totalModules, avgCompletion, pendingTrainings } });
  } catch (error) {
    console.error('getMetrics error:', error);
    res.status(500).json({ error: 'Failed to fetch metrics' });
  }
}

// Lightweight roster for assignment dropdowns: only the fields the selects
// render, so "show me everyone eligible" stays cheap as the user table grows.
export async function getUserRoster(req, res) {
  try {
    // Peer-partner candidates are everyone (minus self, done client-side);
    // supervisor candidates are supervisors + admins. One query, filtered
    // client-side by role — keeps this helper single-purpose.
    const rows = await query(
      `SELECT id, fullName, role, division FROM \`User\` ORDER BY fullName ASC`, []);
    res.json({ users: rows });
  } catch (error) {
    console.error('getUserRoster error:', error);
    res.status(500).json({ error: 'Failed to fetch user roster' });
  }
}

export async function getUsers(req, res) {
  try {
    // OPT-IN PAGINATION (?page) — see utils/paging.js. Without the param the
    // full list is returned, exactly as before, so pages migrate gradually.
    const paging = parsePaging(req);
    if (paging.hasPageParam) {
      // Filters move server-side for paged calls; the legacy call returns
      // everything and still filters client-side.
      const { role, tempPassword, q } = req.query;
      const conds = [];
      const vals = [];
      if (role && role !== 'ALL') { conds.push('u.role = ?'); vals.push(role); }
      if (tempPassword === 'true' || tempPassword === '1') { conds.push('u.mustChangePassword = TRUE'); }
      if (q && String(q).trim() !== '') {
        conds.push('(u.fullName LIKE ? OR u.email LIKE ? OR u.employeeId LIKE ?)');
        const like = `%${String(q).trim()}%`;
        vals.push(like, like, like);
      }
      const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';

      const [countRows, rows] = await Promise.all([
        queryOne(`SELECT COUNT(*) AS total FROM \`User\` u ${where}`, vals),
        query(
`SELECT u.id, u.fullName, u.email, u.employeeId, u.role, u.division, u.startDate, u.mustChangePassword,
        sup.id as supervisorId, sup.fullName as supervisorName,
        pp.id as peerPartnerId, pp.fullName as peerPartnerName,
        r.id as recordId, r.phaseId, r.startDate AS recordStartDate, r.completedAt
       FROM \`User\` u
       LEFT JOIN \`User\` sup ON u.supervisorId=sup.id
       LEFT JOIN \`User\` pp ON u.peerPartnerId=pp.id
       LEFT JOIN OnboardingRecord r ON u.id=r.userId
       ${where}
       ORDER BY u.createdAt ASC
       LIMIT ${paging.pageSize} OFFSET ${paging.offset}`,
          [...vals]
        )
      ]);

      const formatted = rows.map(u => ({
        id: u.id, fullName: u.fullName, email: u.email, employeeId: u.employeeId, role: u.role, division: u.division,
        startDate: resolveStartDate(u, { startDate: u.recordStartDate }),
        mustChangePassword: !!u.mustChangePassword,
        supervisor: u.supervisorId ? { id: u.supervisorId, fullName: u.supervisorName } : null,
        peerPartner: u.peerPartnerId ? { id: u.peerPartnerId, fullName: u.peerPartnerName } : null,
        onboardingRecord: u.recordId ? { id: u.recordId, phaseId: u.phaseId, startDate: u.recordStartDate, completedAt: u.completedAt } : null
      }));

      const total = Number(countRows?.total ?? 0);
      return res.json({
        users: formatted,
        page: paging.page,
        pageSize: paging.pageSize,
        total,
        hasMore: paging.page * paging.pageSize < total
      });
    }

    const users = await query(
`SELECT u.id, u.fullName, u.email, u.employeeId, u.role, u.division, u.startDate, u.mustChangePassword,
        sup.id as supervisorId, sup.fullName as supervisorName,
        pp.id as peerPartnerId, pp.fullName as peerPartnerName,
        r.id as recordId, r.phaseId, r.startDate AS recordStartDate, r.completedAt
       FROM \`User\` u
       LEFT JOIN \`User\` sup ON u.supervisorId=sup.id
       LEFT JOIN \`User\` pp ON u.peerPartnerId=pp.id
       LEFT JOIN OnboardingRecord r ON u.id=r.userId`, []);
    const formatted = users.map(u => ({
      id: u.id, fullName: u.fullName, email: u.email, employeeId: u.employeeId, role: u.role, division: u.division,
      // Official start date (User.startDate), falling back to the journey's
      // start date for accounts created before migration 009.
      startDate: resolveStartDate(u, { startDate: u.recordStartDate }),
      mustChangePassword: !!u.mustChangePassword,
      supervisor: u.supervisorId ? { id: u.supervisorId, fullName: u.supervisorName } : null,
      peerPartner: u.peerPartnerId ? { id: u.peerPartnerId, fullName: u.peerPartnerName } : null,
      onboardingRecord: u.recordId ? { id: u.recordId, phaseId: u.phaseId, startDate: u.recordStartDate, completedAt: u.completedAt } : null
    }));
    res.json({ users: formatted });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
}

export async function assignSupervisor(req, res) {
  try {
    const { id } = req.params;
    const { supervisorId } = req.body;
    await query(`UPDATE \`User\` SET supervisorId=? WHERE id=?`, [supervisorId ? supervisorId : null, id]);
    const user = await queryOne(`SELECT u.id, u.fullName, sup.fullName as supervisorName FROM \`User\` u LEFT JOIN \`User\` sup ON u.supervisorId=sup.id WHERE u.id=?`, [id]);
    res.json({ user: { ...user, supervisor: { fullName: user?.supervisorName || null } } });
  } catch (error) {
    res.status(500).json({ error: 'Failed to assign supervisor' });
  }
}

export async function assignPeerPartner(req, res) {
  try {
    const { id } = req.params;
    const { peerPartnerId } = req.body;
    await query(`UPDATE \`User\` SET peerPartnerId=? WHERE id=?`, [peerPartnerId ? peerPartnerId : null, id]);
    const user = await queryOne(`SELECT u.id, u.fullName, pp.fullName as peerPartnerName FROM \`User\` u LEFT JOIN \`User\` pp ON u.peerPartnerId=pp.id WHERE u.id=?`, [id]);
    res.json({ user: { ...user, peerPartner: { fullName: user?.peerPartnerName || null } } });
  } catch (error) {
    res.status(500).json({ error: 'Failed to assign peer partner' });
  }
}

export async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { fullName, email, employeeId, division, role, password, startDate } = req.body;
    const existingUser = await queryOne(`SELECT * FROM \`User\` WHERE id=?`, [id]);
    if (!existingUser) return res.status(404).json({ error: 'User not found' });
    if (email && email !== existingUser.email) {
      const emailExists = await queryOne(`SELECT id FROM \`User\` WHERE email=?`, [email]);
      if (emailExists) return res.status(400).json({ error: 'Email already in use by another user' });
    }
    if (employeeId && employeeId !== existingUser.employeeId) {
      const empIdExists = await queryOne(`SELECT id FROM \`User\` WHERE employeeId=?`, [employeeId]);
      if (empIdExists) return res.status(400).json({ error: 'Employee ID already in use' });
    }
    // Same rule as createUser, evaluated against the *resulting* values so an
    // admin cannot blank the division or demote an employee to EMPLOYEE and
    // leave them without one.
    const nextRole = role !== undefined ? role : existingUser.role;
    const nextDivision = division !== undefined ? division : existingUser.division;
    if (nextRole === 'EMPLOYEE' && !nextDivision?.trim()) {
      return res.status(400).json({ error: 'Division is required for employees.' });
    }
    const updates = [];
    const vals = [];
    if (fullName !== undefined) { updates.push('fullName=?'); vals.push(fullName.trim()); }
    if (email !== undefined) { updates.push('email=?'); vals.push(email.trim()); }
    if (employeeId !== undefined) { updates.push('employeeId=?'); vals.push(employeeId.trim()); }
    if (division !== undefined) { updates.push('division=?'); vals.push(division ? division.trim() : null); }
    if (role !== undefined) { updates.push('role=?'); vals.push(role); }
    if (startDate !== undefined) { updates.push('startDate=?'); vals.push(parseStartDate(startDate)); }
    if (password && password.trim() !== '') {
      updates.push('passwordHash=?'); vals.push(await bcrypt.hash(password, 10));
      updates.push('mustChangePassword=true');
    }
    if (updates.length) { vals.push(id); await query(`UPDATE \`User\` SET ${updates.join(',')} WHERE id=?`, vals); }

    if ((role || existingUser.role) === 'EMPLOYEE') {
      const record = await queryOne(`SELECT id, phaseId FROM OnboardingRecord WHERE userId=?`, [id]);
      if (!record) {
        const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
        const recId = genId();
        await query(`INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?,?,?,NOW(),false)`, [recId, id, firstPhase?.id || null]);
      } else if (!record.phaseId) {
        const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
        if (firstPhase) {
          await query(`UPDATE OnboardingRecord SET phaseId=? WHERE id=?`, [firstPhase.id, record.id]);
        }
      }
    }

    const user = await queryOne(
      `SELECT u.id, u.fullName, u.email, u.employeeId, u.role, u.division,
        sup.id as supervisorId, sup.fullName as supervisorName,
        pp.id as peerPartnerId, pp.fullName as peerPartnerName
       FROM \`User\` u LEFT JOIN \`User\` sup ON u.supervisorId=sup.id LEFT JOIN \`User\` pp ON u.peerPartnerId=pp.id WHERE u.id=?`, [id]
    );
    res.json({ user: { ...user, supervisor: user.supervisorId ? { id: user.supervisorId, fullName: user.supervisorName } : null, peerPartner: user.peerPartnerId ? { id: user.peerPartnerId, fullName: user.peerPartnerName } : null } });
  } catch (error) {
    console.error('updateUser error:', error);
    res.status(500).json({ error: 'Failed to update user' });
  }
}

// Tables captured in the audit snapshot and wiped with the user, listed in
// FK-safe restore order. RefreshToken rows are cleared but never restored
// (tokens are revoked, not recovered).
const AUDITED_TABLES = [
  'OnboardingRecord', 'RequirementSubmission', 'Milestone', 'JournalEntry',
  'QuizSubmission', 'TrainingRecord', 'OnboardingKitFile', 'UserModuleProgress',
  'UserSettings', 'CalendarEvent', 'EmployeeProfile', 'EmployeeFeedbackSurvey',
  'FeedbackResponse', 'TwoFactorCode'
];

// Retention window for recovery snapshots, in days. Snapshots older than
// this are permanently unrecoverable (their user data was already hard-
// deleted at delete time — the audit row is the only surviving copy).
// Overridable for policy changes without a code deploy.
const AUDIT_RETENTION_DAYS = Math.max(parseInt(process.env.DELETION_AUDIT_RETENTION_DAYS, 10) || 90, 1);

// Called opportunistically by the admin delete/list endpoints — no cron or
// background timer needed (the NAS runs bare nohup node). Uses the deletedAt
// index, so the DELETE is cheap; admin traffic alone keeps the table pruned.
async function purgeExpiredAudits() {
  try {
    const result = await query(
      `DELETE FROM UserDeletionAudit WHERE deletedAt < NOW() - INTERVAL ? DAY`,
      [AUDIT_RETENTION_DAYS]
    );
    if (result?.affectedRows > 0) {
      console.log(`[admin] purged ${result.affectedRows} expired deletion audit snapshot(s) (>${AUDIT_RETENTION_DAYS} days)`);
    }
  } catch (err) {
    console.warn('[admin] deletion audit purge failed (list/delete continues):', err.message);
  }
}

export async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (req.user && req.user.userId === id) return res.status(400).json({ error: 'You cannot delete your own account' });
    await purgeExpiredAudits();
    const user = await queryOne(`SELECT * FROM \`User\` WHERE id=?`, [id]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // ── Snapshot everything for the audit / recovery log BEFORE deleting ──
    const snapshotResults = await Promise.all([
      query(`SELECT * FROM Meeting WHERE employeeId=? OR organizerId=?`, [id, id]),
      ...AUDITED_TABLES.map(t => query(`SELECT * FROM \`${t}\` WHERE userId=?`, [id]))
    ]);
    const relatedRows = {};
    const relatedCounts = {};
    snapshotResults.forEach((rows, i) => {
      const table = i === 0 ? 'Meeting' : AUDITED_TABLES[i - 1];
      relatedRows[table] = rows;
      relatedCounts[table] = rows.length;
    });

    const actor = req.user?.userId
      ? await queryOne(`SELECT fullName FROM \`User\` WHERE id=?`, [req.user.userId])
      : null;

    // NOTE: passwordHash is intentionally kept in the snapshot -- restore
    // needs it so the recovered account is loggable (bcrypt hashes are
    // one-way; mustChangePassword is forced true on restore anyway).
    const userRow = user;

    await query(
      `INSERT INTO UserDeletionAudit
        (id, deletedUserId, deletedUserName, deletedUserEmail, deletedUserEmployeeId,
         deletedByUserId, deletedByName, userRow, relatedRows, relatedCounts, deletedAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,NOW(3))`,
      [
        genId(), user.id, user.fullName, user.email, user.employeeId,
        req.user?.userId || null, actor?.fullName || null,
        JSON.stringify(userRow), JSON.stringify(relatedRows), JSON.stringify(relatedCounts)
      ]
    );

    // ── Actual deletion (related records first, FK constraints) ──
    // Clear self-referencing FKs on other users pointing to this user
    await query(`UPDATE \`User\` SET supervisorId=NULL WHERE supervisorId=?`, [id]);
    await query(`UPDATE \`User\` SET peerPartnerId=NULL WHERE peerPartnerId=?`, [id]);
    // RESTRICT FK tables — must be deleted manually
    await query(`DELETE FROM OnboardingRecord WHERE userId=?`, [id]);
    await query(`DELETE FROM RequirementSubmission WHERE userId=?`, [id]);
    await query(`DELETE FROM Milestone WHERE userId=?`, [id]);
    await query(`DELETE FROM Meeting WHERE employeeId=? OR organizerId=?`, [id, id]);
    await query(`DELETE FROM JournalEntry WHERE userId=?`, [id]);
    await query(`DELETE FROM QuizSubmission WHERE userId=?`, [id]);
    // CASCADE FK tables — explicit delete for safety
    await query(`DELETE FROM TrainingRecord WHERE userId=?`, [id]);
    await query(`DELETE FROM OnboardingKitFile WHERE userId=?`, [id]);
    await query(`DELETE FROM UserModuleProgress WHERE userId=?`, [id]);
    await query(`DELETE FROM UserSettings WHERE userId=?`, [id]);
    await query(`DELETE FROM CalendarEvent WHERE userId=?`, [id]);
    await query(`DELETE FROM EmployeeProfile WHERE userId=?`, [id]);
    await query(`DELETE FROM EmployeeFeedbackSurvey WHERE userId=?`, [id]);
    // Tables without FK constraints — prevent orphan rows
    await query(`DELETE FROM FeedbackResponse WHERE userId=?`, [id]);
    await query(`DELETE FROM RefreshToken WHERE userId=?`, [id]);
    await query(`DELETE FROM TwoFactorCode WHERE userId=?`, [id]);
    await query(`DELETE FROM \`User\` WHERE id=?`, [id]);

    res.json({ message: 'User deleted successfully', auditLog: 'A recovery snapshot was saved to the deletion audit.' });
  } catch (error) {
    console.error('deleteUser error:', error);
    res.status(500).json({ error: 'Failed to delete user' });
  }
}

export async function getDeletedUsers(req, res) {
  try {
    await purgeExpiredAudits();

    // Snapshot retention policy is decided at purge time; surfaced here so
    // the UI can caption the card with the real window in effect.
    const retentionDays = AUDIT_RETENTION_DAYS;

    const paging = parsePaging(req);
    const [{ total } = { total: 0 }] = await query(
      `SELECT COUNT(*) AS total FROM UserDeletionAudit`, []
    );

    // deletedAt DESC keeps newest deletions first and rides the existing
    // UserDeletionAudit_deletedAt_idx, so OFFSET paging stays cheap.
    const audits = await query(
      `SELECT id, deletedUserId, deletedUserName, deletedUserEmail, deletedUserEmployeeId,
              deletedByName, deletedAt, restoredAt, restoredByName
         FROM UserDeletionAudit
        ORDER BY deletedAt DESC
        LIMIT ${paging.pageSize} OFFSET ${paging.offset}`
    );

    res.json({ audits, page: paging.page, pageSize: paging.pageSize, total, hasMore: paging.page * paging.pageSize < total, retentionDays });
  } catch (error) {
    console.error('getDeletedUsers error:', error);
    res.status(500).json({ error: 'Failed to fetch deletion audit' });
  }
}

export async function restoreDeletedUser(req, res) {
  try {
    const { auditId } = req.params;
    const audit = await queryOne(`SELECT * FROM UserDeletionAudit WHERE id=?`, [auditId]);
    if (!audit) return res.status(404).json({ error: 'Audit record not found' });
    if (audit.restoredAt) return res.status(409).json({ error: 'This account has already been restored.' });

    // mysql2 returns JSON columns already parsed
    const userRow = typeof audit.userRow === 'string' ? JSON.parse(audit.userRow) : audit.userRow;
    const relatedRows = typeof audit.relatedRows === 'string' ? JSON.parse(audit.relatedRows) : (audit.relatedRows || {});

    // Refuse if email / employee ID / id is now occupied by a different account
    const clash = await queryOne(
      `SELECT id FROM \`User\` WHERE email=? OR employeeId=? OR id=?`,
      [userRow.email, userRow.employeeId, userRow.id]
    );
    if (clash) return res.status(409).json({ error: 'Cannot restore: the email or employee ID is already in use by another account.' });

    // Supervisor / peer partner links were cleared at delete time and cannot
    // be recovered; password must be re-setup on first login.
    // Older audit snapshots (pre-migration-010 patch) have no passwordHash;
    // fall back to a fresh temp password hash of the Employee ID so the
    // restored account is always loggable and forced to reset.
    const loginHash = userRow.passwordHash || await bcrypt.hash(String(userRow.employeeId || 'changeme'), 10);
    const restoredUser = {
      fullName: userRow.fullName || null,
      email: userRow.email || null,
      employeeId: userRow.employeeId || null,
      passwordHash: loginHash,
      mustChangePassword: true,
      role: userRow.role,
      supervisorId: null,
      peerPartnerId: null,
      division: userRow.division || null,
      officeLocation: userRow.officeLocation || null,
      startDate: userRow.startDate || null,
      createdAt: userRow.createdAt || new Date(),
      updatedAt: new Date()
    };
    await query(
      `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, mustChangePassword, role, supervisorId, peerPartnerId, division, officeLocation, startDate, createdAt, updatedAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        userRow.id, restoredUser.fullName, restoredUser.email, restoredUser.employeeId,
        restoredUser.passwordHash, restoredUser.mustChangePassword, restoredUser.role,
        restoredUser.supervisorId, restoredUser.peerPartnerId, restoredUser.division,
        restoredUser.officeLocation, restoredUser.startDate, restoredUser.createdAt, restoredUser.updatedAt
      ]
    );

    // Reinsert related rows best-effort; a row belonging to since-archived
    // modules/phases can legitimately fail its FK — skip it, not the restore.
    let restoredRelated = 0;
    for (const [table, rows] of Object.entries(relatedRows)) {
      if (!Array.isArray(rows) || rows.length === 0) continue;
      for (const row of rows) {
        const cols = Object.keys(row);
        const vals = cols.map(c => {
          const v = row[c];
          return v && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v;
        });
        try {
          await query(
            `INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
            vals
          );
          restoredRelated += 1;
        } catch (rowErr) {
          console.warn(`[restore] skipping ${table} row ${row.id}:`, rowErr.message);
        }
      }
    }

    const actor = await queryOne(`SELECT fullName FROM \`User\` WHERE id=?`, [req.user.userId]);
    await query(
      `UPDATE UserDeletionAudit SET restoredAt=NOW(3), restoredByName=? WHERE id=?`,
      [actor?.fullName || req.user.userId, auditId]
    );

    res.json({ message: `${restoredUser.fullName} has been restored.`, relatedRestored: restoredRelated });
  } catch (error) {
    console.error('restoreDeletedUser error:', error);
    res.status(500).json({ error: 'Failed to restore user' });
  }
}

// =============================================================================
// Onboarding Modules (Admin CRUD)
// =============================================================================

export async function createModule(req, res) {
  try {
    const { title, description, type, content, order, openAt } = req.body;
    const id = genId();
    await query(
      `INSERT INTO OnboardingModule (id, title, description, type, content, \`order\`, openAt, isArchived, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,false,NOW(),NOW())`,
      [id, title, description || null, type || 'TEXT_CONTENT', content || null, order, openAt ? new Date(openAt) : null]
    );
    const module = await queryOne(`SELECT * FROM OnboardingModule WHERE id=?`, [id]);
    res.status(201).json({ module });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create module' });
  }
}

export async function getModules(req, res) {
  try {
    const isArchived = req.query.archived === 'true' ? 1 : 0;
    const modules = await query(`SELECT * FROM OnboardingModule WHERE isArchived=? ORDER BY \`order\` ASC`, [isArchived]);
    const moduleIds = modules.map(m => m.id);
    let requirements = [];
    if (moduleIds.length) {
      requirements = await query(
        `SELECT r.id, r.phaseId, r.moduleId, p.name as phaseName FROM Requirement r LEFT JOIN Phase p ON r.phaseId=p.id WHERE r.moduleId IN (${moduleIds.map(() => '?').join(',')})`,
        moduleIds
      );
    }
    const formatted = modules.map(m => ({
      ...m,
      requirements: requirements.filter(r => r.moduleId === m.id).map(r => ({ id: r.id, phaseId: r.phaseId, phase: { name: r.phaseName } }))
    }));
    res.json({ modules: formatted });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch modules' });
  }
}

export async function updateModule(req, res) {
  try {
    const { id } = req.params;
    const { title, description, type, content, order, openAt, isArchived } = req.body;
    const updates = [];
    const vals = [];
    if (title !== undefined) { updates.push('title=?'); vals.push(title); }
    if (description !== undefined) { updates.push('description=?'); vals.push(description); }
    if (type !== undefined) { updates.push('type=?'); vals.push(type); }
    if (content !== undefined) { updates.push('content=?'); vals.push(content); }
    if (order !== undefined) { updates.push('`order`=?'); vals.push(order); }
    if (openAt !== undefined) { updates.push('openAt=?'); vals.push(openAt ? new Date(openAt) : null); }
    if (isArchived !== undefined) { updates.push('isArchived=?'); vals.push(isArchived); }
    if (updates.length) { updates.push('updatedAt=NOW()'); vals.push(id); await query(`UPDATE OnboardingModule SET ${updates.join(',')} WHERE id=?`, vals); }
    const module = await queryOne(`SELECT * FROM OnboardingModule WHERE id=?`, [id]);
    res.json({ module });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update module' });
  }
}

export async function archiveModule(req, res) {
  try {
    const { id } = req.params;
    await query(`UPDATE OnboardingModule SET isArchived=true WHERE id=?`, [id]);
    const module = await queryOne(`SELECT * FROM OnboardingModule WHERE id=?`, [id]);
    res.json({ message: 'Module archived successfully', module });
  } catch (error) {
    res.status(500).json({ error: 'Failed to archive module' });
  }
}

export async function deleteModulePermanent(req, res) {
  try {
    const { id } = req.params;
    await query(`DELETE FROM UserModuleProgress WHERE moduleId=?`, [id]);
    await query(`DELETE FROM RequirementSubmission WHERE requirementId IN (SELECT id FROM Requirement WHERE moduleId=?)`, [id]);
    await query(`DELETE FROM Requirement WHERE moduleId=?`, [id]);
    await query(`DELETE FROM OnboardingModule WHERE id=?`, [id]);
    res.json({ message: 'Module permanently deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete module permanently' });
  }
}

export async function generateModuleUploadUrl(req, res) {
  try {
    const { fileName } = req.body;
    if (!fileName) return res.status(400).json({ error: 'fileName is required' });
    const cleanFileName = fileName.replace(/[^a-zA-Z0-9.\-_]/g, '_');
    const filePath = `admin-modules/${Date.now()}_${cleanFileName}`;
    if (supabaseAdmin) {
      try {
        let { data, error } = await supabaseAdmin.storage.from('onboarding').createSignedUploadUrl(filePath);
        if (!error && data?.signedUrl) {
          const publicUrlData = supabaseAdmin.storage.from('onboarding').getPublicUrl(filePath);
          return res.json({ uploadUrl: data.signedUrl, path: filePath, fileUrl: publicUrlData.data?.publicUrl || null });
        }
      } catch {}
    }
    res.json({ uploadUrl: null, path: filePath, fileUrl: null });
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate module upload URL' });
  }
}

export async function pushOnboardingKitFile(req, res) {
  try {
    const { userId } = req.params;
    const { title, fileUrl } = req.body;
    const id = genId();
    await query(`INSERT INTO OnboardingKitFile (id, userId, title, fileUrl, createdAt) VALUES (?,?,?,?,NOW())`, [id, userId, title, fileUrl]);
    const kitFile = await queryOne(`SELECT * FROM OnboardingKitFile WHERE id=?`, [id]);
    res.status(201).json({ kitFile });
  } catch (error) {
    res.status(500).json({ error: 'Failed to push onboarding kit file' });
  }
}

export async function markTrainingAttended(req, res) {
  try {
    const { id } = req.params;
    await query(`UPDATE TrainingRecord SET status='ATTENDED', attendedAt=NOW() WHERE id=?`, [id]);
    const record = await queryOne(`SELECT * FROM TrainingRecord WHERE id=?`, [id]);
    res.json({ record });
  } catch (error) {
    res.status(500).json({ error: 'Failed to mark training as attended' });
  }
}

// =============================================================================
// Phases
// =============================================================================

export async function createPhase(req, res) {
  try {
    const { name, description, order } = req.body;
    const id = genId();
    await query(`INSERT INTO Phase (id, name, description, \`order\`, isArchived) VALUES (?,?,?,?,false)`, [id, name, description, order]);
    const phase = await queryOne(`SELECT * FROM Phase WHERE id=?`, [id]);
    res.status(201).json({ phase });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create phase' });
  }
}

export async function getPhases(req, res) {
  try {
    const isArchived = req.query.archived === 'true' ? 1 : 0;
    const phases = await query(`SELECT * FROM Phase WHERE isArchived=? ORDER BY \`order\` ASC`, [isArchived]);
    const phaseIds = phases.map(p => p.id);
    let criteria = [];
    if (phaseIds.length) {
      criteria = await query(`SELECT * FROM PhaseCriterion WHERE phaseId IN (${phaseIds.map(() => '?').join(',')})`, phaseIds);
    }
    const formatted = phases.map(p => ({ ...p, criteria: criteria.filter(c => c.phaseId === p.id) }));
    res.json({ phases: formatted });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch phases' });
  }
}

export async function updatePhase(req, res) {
  try {
    const { id } = req.params;
    const { name, description, order, isArchived } = req.body;
    const updates = [];
    const vals = [];
    if (name !== undefined) { updates.push('name=?'); vals.push(name); }
    if (description !== undefined) { updates.push('description=?'); vals.push(description); }
    if (order !== undefined) { updates.push('`order`=?'); vals.push(order); }
    if (isArchived !== undefined) { updates.push('isArchived=?'); vals.push(isArchived ? 1 : 0); }
    if (updates.length) {
      vals.push(id);
      await query(`UPDATE Phase SET ${updates.join(',')} WHERE id=?`, vals);
    }
    const phase = await queryOne(`SELECT * FROM Phase WHERE id=?`, [id]);
    res.json({ phase });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update phase' });
  }
}

export async function archivePhase(req, res) {
  try {
    const { id } = req.params;
    await query(`UPDATE Phase SET isArchived=true WHERE id=?`, [id]);
    const phase = await queryOne(`SELECT * FROM Phase WHERE id=?`, [id]);
    res.json({ message: 'Phase archived successfully', phase });
  } catch (error) {
    res.status(500).json({ error: 'Failed to archive phase' });
  }
}

export async function deletePhasePermanent(req, res) {
  try {
    const { id } = req.params;
    await query(`UPDATE OnboardingRecord SET phaseId=NULL WHERE phaseId=?`, [id]);
    await query(`DELETE FROM RequirementSubmission WHERE requirementId IN (SELECT id FROM Requirement WHERE phaseId=?)`, [id]);
    await query(`DELETE FROM Requirement WHERE phaseId=?`, [id]);
    await query(`DELETE FROM PhaseCriterion WHERE phaseId=?`, [id]);
    await query(`DELETE FROM JournalEntry WHERE phaseId=?`, [id]);
    await query(`DELETE FROM Phase WHERE id=?`, [id]);
    res.json({ message: 'Phase permanently deleted successfully' });
  } catch (error) {
    console.error('deletePhasePermanent error:', error);
    res.status(500).json({ error: 'Failed to delete phase permanently' });
  }
}

export async function getPhaseCriteria(req, res) {
  try {
    const { id } = req.params;
    const criteria = await query(`SELECT * FROM PhaseCriterion WHERE phaseId=?`, [id]);
    res.json({ criteria });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch phase criteria' });
  }
}

const CRITERION_TYPES = ['REQUIREMENT_APPROVED', 'MILESTONE_COMPLETED', 'MEETING_COMPLETED', 'JOURNAL_MIN_COUNT', 'MODULE_COMPLETED'];

// Meeting.meetingType is VARCHAR(191) since migrations/005, so the valid codes
// are whatever the CustomMeetingType table holds. A criterion whose targetRef is
// not one of them can never be satisfied, because evaluateCriterion compares
// the raw string against Meeting.meetingType.
// FALLBACK is only used when that table is unavailable.
const FALLBACK_MEETING_TYPES = ['ORIENTATION', 'TARGET_SETTING', 'COACHING_1MO', 'COACHING_3MO', 'COACHING_6MO', 'COACHING_1YR', 'OATH_TAKING'];

async function validMeetingTypeCodes() {
  try {
    const rows = await query('SELECT code FROM CustomMeetingType');
    if (rows.length) return rows.map(r => String(r.code).trim().toUpperCase());
  } catch {
    // Table missing (migration 005 not applied) - fall through to the list.
  }
  return FALLBACK_MEETING_TYPES;
}

// MySQL throws a truncation error when the live DB enum is older than the
// code (e.g. migrations/001 was never applied, so 'MODULE_COMPLETED' is
// rejected). Surface that as an actionable message instead of a generic 500.
function criterionDbError(action, error) {
  console.error(`${action} error:`, error);
  const msg = String(error?.message || '');
  if (/truncat|enum|data too long/i.test(msg)) {
    return 'Database rejected this criterion type — apply migrations/001-add-module-completed-criterion.sql to the database, then retry.';
  }
  return `Failed to ${action === 'createPhaseCriterion' ? 'create' : 'update'} criterion`;
}

async function validateCriterionInput(type, targetRef) {
  if (!type || !CRITERION_TYPES.includes(type)) {
    return 'Valid criterion type is required';
  }
  if (type === 'MODULE_COMPLETED') {
    if (!targetRef) return 'Please select a module for this criterion.';
    const mod = await queryOne(`SELECT id FROM OnboardingModule WHERE id=? AND isArchived=false`, [targetRef]);
    if (!mod) return 'Selected module no longer exists. Please pick another module.';
  } else if (type === 'REQUIREMENT_APPROVED') {
    // targetRef must be a real Requirement id — a hand-typed label (e.g.
    // "UPLOADING_PRE-EMPLOYMENT REQUIREMENTS") can never match the UUID stored
    // on RequirementSubmission.requirementId, leaving the phase stuck forever.
    if (!targetRef) return 'Please select a requirement for this criterion.';
    const req = await queryOne(`SELECT id, title FROM Requirement WHERE id=? AND isArchived=false`, [targetRef]);
    if (!req) return 'Selected requirement does not exist. Pick one from the requirements dropdown — do not type a label by hand.';
  } else if (type === 'MEETING_COMPLETED') {
    // Meeting.meetingType is VARCHAR and the valid codes live in
    // CustomMeetingType (migrations/005). Anything outside that set can never
    // match, which would block the phase forever with no visible reason.
    const valid = await validMeetingTypeCodes();
    if (!targetRef) return `Please select a meeting type (${valid.join(', ')}).`;
    const clean = String(targetRef).trim().toUpperCase();
    if (!valid.includes(clean)) {
      return `"${targetRef}" is not a valid meeting type. Use one of: ${valid.join(', ')}.`;
    }
    return null;
  } else if (type === 'MILESTONE_COMPLETED') {
    // Milestone.type is free text, but normalise it here so the admin-facing
    // value matches what the "Mark done" control writes back.
    if (!targetRef) return 'Please provide a milestone type (e.g. 1ST_WEEK_CHECKIN).';
    return null;
  } else if (type !== 'JOURNAL_MIN_COUNT' && !targetRef) {
    return 'Please provide a target reference for this criterion.';
  }
  return null;
}

// MEETING.meetingType is a fixed ENUM and evaluateCriterion compares the raw
// string, so store it uppercased to match. Keeps "orientation" from becoming a
// criterion that silently never passes.
function normalizeTargetRef(type, targetRef) {
  if (targetRef === null || targetRef === undefined) return targetRef;
  if (type === 'MEETING_COMPLETED') {
    const raw = String(targetRef).trim();
    const norm = raw.toUpperCase().replace(/[\s_\-()]+/g, '');
    if (['COACHING1MO', 'COACHING1M', '1STMONTHCOACHING', '1MONTHCOACHING', 'FIRSTMONTHCOACHING', 'COACHINGANDMENTORING', 'COACHINGANDMENTORINGWITHSUPERVISOR'].includes(norm) || (norm.includes('1') && norm.includes('MONTH'))) {
      return 'COACHING_1MO';
    }
    if (['COACHING3MO', 'COACHING3M', '3RDMONTHCOACHING', '3MONTHCOACHING', '3MONTHSCOACHING', 'THIRDMONTHCOACHING', 'COACHING3MONTHS'].includes(norm) || (norm.includes('3') && norm.includes('MONTH')) || norm.includes('THIRD')) {
      return 'COACHING_3MO';
    }
    if (['COACHING6MO', 'COACHING6M', '6THMONTHCOACHING', '6MONTHCOACHING', '6MONTHSCOACHING', 'SIXTHMONTHCOACHING', 'COACHING6MONTHS'].includes(norm) || (norm.includes('6') && norm.includes('MONTH')) || norm.includes('SIXTH')) {
      return 'COACHING_6MO';
    }
    if (['COACHING1YR', 'COACHING1Y', '1STYEARCOACHING', '1YEARCOACHING', 'FIRSTYEARCOACHING', 'COACHING1YEAR'].includes(norm) || (norm.includes('1') && norm.includes('YEAR')) || norm.includes('FIRSTYEAR')) {
      return 'COACHING_1YR';
    }
    if (norm === 'TARGETSETTING' || norm === 'TARGETSETING') {
      return 'TARGET_SETTING';
    }
    return raw.toUpperCase();
  }
  return String(targetRef).trim();
}

export async function createPhaseCriterion(req, res) {
  try {
    const { id } = req.params;
    const { type, minCount } = req.body;
    const targetRef = normalizeTargetRef(type, req.body.targetRef);
    const validationError = await validateCriterionInput(type, targetRef);
    if (validationError) return res.status(400).json({ error: validationError });
    // Prevent the same target being added twice to one phase (any type, not
    // just modules/requirements — duplicate criteria just confuse the UI).
    if (targetRef) {
      const dup = await queryOne(`SELECT id FROM PhaseCriterion WHERE phaseId=? AND type=? AND targetRef=?`, [id, type, targetRef]);
      if (dup) return res.status(400).json({ error: `This ${criterionNoun(type)} is already a criterion for this phase.` });
    }
    const cid = genId();
    await query(`INSERT INTO PhaseCriterion (id, phaseId, type, targetRef, minCount) VALUES (?,?,?,?,?)`, [cid, id, type, targetRef, minCount]);
    const criterion = await queryOne(`SELECT * FROM PhaseCriterion WHERE id=?`, [cid]);
    res.status(201).json({ criterion });
  } catch (error) {
    res.status(500).json({ error: criterionDbError('createPhaseCriterion', error), detail: error.message });
  }
}

export async function updatePhaseCriterion(req, res) {
  try {
    const { id } = req.params;
    const { type, minCount } = req.body;
    const targetRef = normalizeTargetRef(type, req.body.targetRef);
    const validationError = await validateCriterionInput(type, targetRef);
    if (validationError) return res.status(400).json({ error: validationError });
    if (targetRef) {
      const dup = await queryOne(
        `SELECT id FROM PhaseCriterion WHERE phaseId=(SELECT phaseId FROM PhaseCriterion WHERE id=?) AND type=? AND targetRef=? AND id<>?`,
        [id, type, targetRef, id]
      );
      if (dup) return res.status(400).json({ error: `This ${criterionNoun(type)} is already a criterion for this phase.` });
    }
    await query(`UPDATE PhaseCriterion SET type=?, targetRef=?, minCount=? WHERE id=?`, [type, targetRef, minCount, id]);
    const criterion = await queryOne(`SELECT * FROM PhaseCriterion WHERE id=?`, [id]);
    res.json({ criterion });
  } catch (error) {
    res.status(500).json({ error: criterionDbError('updatePhaseCriterion', error), detail: error.message });
  }
}

function criterionNoun(type) {
  return {
    MODULE_COMPLETED: 'module',
    REQUIREMENT_APPROVED: 'requirement',
    MEETING_COMPLETED: 'meeting type',
    MILESTONE_COMPLETED: 'milestone',
    JOURNAL_MIN_COUNT: 'journal count'
  }[type] || 'criterion';
}

export async function deletePhaseCriterion(req, res) {
  try {
    const { id } = req.params;
    await query(`DELETE FROM PhaseCriterion WHERE id=?`, [id]);
    res.json({ message: 'Criterion deleted successfully' });
  } catch (error) {
    console.error('deletePhaseCriterion error:', error);
    res.status(500).json({ error: 'Failed to delete criterion' });
  }
}

export async function createRequirement(req, res) {
  try {
    const { title, type, phaseId, moduleId, order } = req.body;
    if (!title || !type || !phaseId) {
      return res.status(400).json({ error: 'Title, type, and phaseId are required' });
    }
    const allowedTypes = ['DOCUMENT_UPLOAD', 'FORM_SUBMISSION', 'MODULE_COMPLETION', 'MEETING_ATTENDANCE', 'EXTERNAL_FORM'];
    if (!allowedTypes.includes(type)) {
      return res.status(400).json({ error: `Valid requirement type is required (${allowedTypes.join(', ')})` });
    }
    const phase = await queryOne(`SELECT id FROM Phase WHERE id=? AND isArchived=false`, [phaseId]);
    if (!phase) return res.status(400).json({ error: 'Selected phase no longer exists.' });
    if (moduleId) {
      const mod = await queryOne(`SELECT id FROM OnboardingModule WHERE id=? AND isArchived=false`, [moduleId]);
      if (!mod) return res.status(400).json({ error: 'Selected module no longer exists.' });
      const dup = await queryOne(`SELECT id FROM Requirement WHERE phaseId=? AND moduleId=? AND isArchived=false`, [phaseId, moduleId]);
      if (dup) return res.status(400).json({ error: 'This module is already linked to this phase.' });
    }
    const id = genId();
    await query(
      `INSERT INTO Requirement (id, title, type, phaseId, moduleId, \`order\`, isArchived) VALUES (?, ?, ?, ?, ?, ?, false)`,
      [id, title, type, phaseId, moduleId || null, Number(order) || 0]
    );
    const requirement = await queryOne(`SELECT * FROM Requirement WHERE id = ?`, [id]);
    res.status(201).json({ requirement });
  } catch (error) {
    console.error('createRequirement error:', error);
    res.status(500).json({ error: 'Failed to create requirement' });
  }
}

export async function deleteRequirement(req, res) {
  try {
    const { id } = req.params;
    await query(`DELETE FROM RequirementSubmission WHERE requirementId = ?`, [id]);
    await query(`DELETE FROM Requirement WHERE id = ?`, [id]);
    res.json({ message: 'Requirement deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete requirement' });
  }
}

export async function getRequirements(req, res) {
  try {
    const requirements = await query(
      `SELECT r.*, p.name as phaseName, m.title as moduleTitle, m.type as moduleType
       FROM Requirement r
       LEFT JOIN Phase p ON r.phaseId=p.id
       LEFT JOIN OnboardingModule m ON r.moduleId=m.id
       WHERE r.isArchived=false ORDER BY r.\`order\` ASC`, []
    );
    const formatted = requirements.map(r => ({
      ...r,
      phase: r.phaseId ? { id: r.phaseId, name: r.phaseName } : null,
      module: r.moduleId ? { id: r.moduleId, title: r.moduleTitle, type: r.moduleType } : null
    }));
    res.json({ requirements: formatted });
  } catch (error) {
    console.error('getRequirements error:', error);
    res.status(500).json({ error: 'Failed to fetch requirements' });
  }
}

export async function getEmployeeChecklist(req, res) {
  try {
    const { userId } = req.params;
    const employee = await queryOne(`SELECT u.*, r.phaseId, r.startDate AS recordStartDate, p.name as phaseName FROM \`User\` u LEFT JOIN OnboardingRecord r ON u.id=r.userId LEFT JOIN Phase p ON r.phaseId=p.id WHERE u.id=?`, [userId]);
    if (!employee) return res.status(404).json({ error: 'Employee not found' });

    // Re-evaluate on read so already-met criteria advance the employee even
    // if no write endpoint ran after the criteria were satisfied.
    await checkAndAdvancePhase(userId);

    const phases = await query(`SELECT * FROM Phase WHERE isArchived=false ORDER BY \`order\` ASC`, []);
    const phaseIds = phases.map(p => p.id);
    const [allRequirements, allCriteria, submissions, milestones, meetings, journalRows, completedModules, allModules, latestJournal] = await Promise.all([
      phaseIds.length ? query(`SELECT r.*, m.type as moduleType FROM Requirement r LEFT JOIN OnboardingModule m ON r.moduleId=m.id WHERE r.isArchived=false AND r.phaseId IN (${phaseIds.map(() => '?').join(',')}) ORDER BY r.\`order\` ASC`, phaseIds) : [],
      phaseIds.length ? query(`SELECT * FROM PhaseCriterion WHERE phaseId IN (${phaseIds.map(() => '?').join(',')})`, phaseIds) : [],
      query(`SELECT * FROM RequirementSubmission WHERE userId=?`, [userId]),
      query(`SELECT * FROM Milestone WHERE userId=?`, [userId]),
      query(`SELECT * FROM Meeting WHERE employeeId=?`, [userId]),
      query(`SELECT COUNT(*) as cnt FROM JournalEntry WHERE userId=?`, [userId]),
      query(`SELECT moduleId, completedAt FROM UserModuleProgress WHERE userId=? AND status='COMPLETED'`, [userId]),
      query(`SELECT id, title, type FROM OnboardingModule WHERE isArchived=false`, []),
      query(`SELECT MAX(createdAt) as latest FROM JournalEntry WHERE userId=?`, [userId])
    ]);

    const journalCount = journalRows[0]?.cnt || 0;
    const completedModuleIds = new Set((completedModules || []).map(r => r.moduleId));
    const moduleMap = {};
    (allModules || []).forEach(m => { moduleMap[m.id] = m; });
    const requirementMap = {};
    (allRequirements || []).forEach(r => { requirementMap[r.id] = r; });
    const approvedSubs = submissions.filter(s => s.status === 'APPROVED');
    // Must mirror phaseAdvancement.js and the employee/supervisor checklist
    // views: a meeting counts as done when EITHER completedAt is set OR status
    // is COMPLETED. Filtering on completedAt alone showed admins "Unmet" for
    // meetings the employee already saw as complete.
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
        return { id: req.id, title: req.title, type: req.type, status: sub ? sub.status : 'NOT_STARTED', feedback: sub?.feedback || null, filePath: sub?.filePath || null, submittedAt: sub?.submittedAt || null, reviewedAt: sub?.reviewedAt || null };
      });
      const criteriaStatus = phaseCriteria.map(crit => {
        let isMet = false, details = '', orphan = false;
        switch (crit.type) {
          case 'REQUIREMENT_APPROVED': {
            const req = requirementMap[crit.targetRef];
            orphan = !req;
            isMet = approvedSubs.some(s => s.requirementId === crit.targetRef);
            details = req ? `Req: ${req.title}` : `Req: ${crit.targetRef} (no matching requirement — misconfigured)`;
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
        return { id: crit.id, type: crit.type, targetRef: crit.targetRef, minCount: crit.minCount, isMet, completedDate: isMet ? completedDateFor(crit) : null, details, orphan, requirementTitle: crit.type === 'REQUIREMENT_APPROVED' ? (requirementMap[crit.targetRef]?.title || null) : undefined, moduleTitle: crit.type === 'MODULE_COMPLETED' ? (moduleMap[crit.targetRef]?.title || null) : undefined, moduleType: crit.type === 'MODULE_COMPLETED' ? (moduleMap[crit.targetRef]?.type || null) : undefined };
      });
      return {
        id: phase.id, name: phase.name, description: phase.description, order: phase.order,
        requirements: requirementsStatus, criteria: criteriaStatus,
        completedReqs: requirementsStatus.filter(r => r.status === 'APPROVED').length,
        totalReqs: requirementsStatus.length,
        completedCrits: criteriaStatus.filter(c => c.isMet).length,
        isCurrent: (employee.phaseId || phases[0]?.id) === phase.id
      };
    });

    res.json({
      employee: { id: employee.id, fullName: employee.fullName, email: employee.email, employeeId: employee.employeeId, division: employee.division, startDate: resolveStartDate(employee, { startDate: employee.recordStartDate }), currentPhase: employee.phaseName || 'PREPARATION' },
      checklist: formattedPhases
    });
  } catch (error) {
    console.error('getEmployeeChecklist error:', error);
    res.status(500).json({ error: 'Failed to fetch employee checklist' });
  }
}

export async function reviewSubmission(req, res) {
  try {
    const { id } = req.params;
    const { status, feedback } = req.body;
    if (!status || !['APPROVED', 'REJECTED_NEEDS_REVISION'].includes(status)) {
      return res.status(400).json({ error: 'Valid status (APPROVED or REJECTED_NEEDS_REVISION) is required' });
    }
    await query(`UPDATE RequirementSubmission SET status=?, feedback=?, reviewedAt=NOW() WHERE id=?`, [status, feedback, id]);
    const submission = await queryOne(`SELECT * FROM RequirementSubmission WHERE id=?`, [id]);
    await checkAndAdvancePhase(submission.userId);

    // Trigger Document Verification Decision Email
    try {
      const user = await queryOne(`SELECT fullName, email FROM \`User\` WHERE id=?`, [submission.userId]);
      const reqDoc = await queryOne(`SELECT title FROM Requirement WHERE id=?`, [submission.requirementId]);
      if (user?.email) {
        sendDocumentDecisionEmail({
          to: user.email,
          employeeName: user.fullName,
          documentName: reqDoc?.title || 'Required Document',
          status,
          remarks: feedback
        }).catch(err => console.error('[admin] Document decision email error:', err.message));
      }
    } catch (mailErr) {
      console.warn('[admin] Failed to trigger document decision email:', mailErr.message);
    }

    res.json({ submission });
  } catch (error) {
    res.status(500).json({ error: 'Failed to review requirement submission' });
  }
}

export async function setMilestone(req, res) {
  try {
    const { userId } = req.params;
    const { type, dueAt, reference, completed = true } = req.body;
    if (!type || !String(type).trim()) return res.status(400).json({ error: 'Milestone type is required (e.g. 1ST_WEEK_CHECKIN).' });
    const user = await queryOne(`SELECT id FROM \`User\` WHERE id=?`, [userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const cleanType = String(type).trim();
    const existing = await queryOne(`SELECT id FROM Milestone WHERE userId=? AND type=?`, [userId, cleanType]);
    if (existing) {
      const updates = ['completedAt=?'];
      const vals = [completed ? new Date() : null];
      if (dueAt !== undefined) { updates.push('dueAt=?'); vals.push(dueAt ? new Date(dueAt) : null); }
      if (reference !== undefined) { updates.push('reference=?'); vals.push(reference || null); }
      vals.push(existing.id);
      await query(`UPDATE Milestone SET ${updates.join(',')} WHERE id=?`, vals);
    } else {
      const mId = genId();
      await query(`INSERT INTO Milestone (id, userId, type, dueAt, completedAt, reference) VALUES (?,?,?,?,?,?)`, [
        mId, userId, cleanType, dueAt ? new Date(dueAt) : null, completed ? new Date() : null, reference || null
      ]);
    }
    const milestone = await queryOne(`SELECT * FROM Milestone WHERE userId=? AND type=?`, [userId, cleanType]);
    await checkAndAdvancePhase(userId);
    res.status(201).json({ milestone });
  } catch (error) {
    console.error('setMilestone error:', error);
    res.status(500).json({ error: 'Failed to set milestone', detail: error.message });
  }
}

export async function getHomepageConfig(req, res) {
  try {
    let config = await queryOne(`SELECT * FROM HomepageConfig LIMIT 1`, []);
    if (!config) {
      const id = genId();
      await query(`INSERT INTO HomepageConfig (id, welcomeVideoUrl, tourVideoUrl, historyVideoUrl, hrisLink) VALUES (?,?,?,?,?)`, [id, '', '', '', '']);
      config = await queryOne(`SELECT * FROM HomepageConfig LIMIT 1`, []);
    }
    res.json({ config });
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve homepage config' });
  }
}

export async function updateHomepageConfig(req, res) {
  try {
    const { welcomeVideoUrl, tourVideoUrl, historyVideoUrl, hrisLink, feedbackFormUrl } = req.body;
    let config = await queryOne(`SELECT * FROM HomepageConfig LIMIT 1`, []);
    if (!config) {
      const id = genId();
      await query(`INSERT INTO HomepageConfig (id, welcomeVideoUrl, tourVideoUrl, historyVideoUrl, hrisLink, feedbackFormUrl) VALUES (?,?,?,?,?,?)`, [id, welcomeVideoUrl || '', tourVideoUrl || '', historyVideoUrl || '', hrisLink || '', feedbackFormUrl || '']);
    } else {
      await query(
        `UPDATE HomepageConfig SET welcomeVideoUrl=?, tourVideoUrl=?, historyVideoUrl=?, hrisLink=?, feedbackFormUrl=? WHERE id=?`,
        [
          welcomeVideoUrl !== undefined ? welcomeVideoUrl : config.welcomeVideoUrl,
          tourVideoUrl !== undefined ? tourVideoUrl : config.tourVideoUrl,
          historyVideoUrl !== undefined ? historyVideoUrl : config.historyVideoUrl,
          hrisLink !== undefined ? hrisLink : config.hrisLink,
          feedbackFormUrl !== undefined ? feedbackFormUrl : (config.feedbackFormUrl || ''),
          config.id
        ]
      );
    }
    config = await queryOne(`SELECT * FROM HomepageConfig LIMIT 1`, []);
    res.json({ config });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update homepage config' });
  }
}

export async function getModuleQuiz(req, res) {
  try {
    const { id } = req.params;
    const quiz = await queryOne(`SELECT * FROM Quiz WHERE id=?`, [id]);
    if (quiz && typeof quiz.questions === 'string') quiz.questions = JSON.parse(quiz.questions);
    res.json({ quiz: quiz || { id, questions: [] } });
  } catch (error) {
    console.error('getModuleQuiz error:', error);
    res.status(500).json({ error: 'Failed to fetch quiz details' });
  }
}

export async function upsertQuiz(req, res) {
  try {
    const { id } = req.params;
    const { title, questions } = req.body;
    const existing = await queryOne(`SELECT id FROM Quiz WHERE id=?`, [id]);
    if (existing) {
      await query(`UPDATE Quiz SET title=?, questions=? WHERE id=?`, [title || 'Module Quiz', JSON.stringify(questions || []), id]);
    } else {
      await query(`INSERT INTO Quiz (id, title, questions) VALUES (?,?,?)`, [id, title || 'Module Quiz', JSON.stringify(questions || [])]);
    }
    const quiz = await queryOne(`SELECT * FROM Quiz WHERE id=?`, [id]);
    if (quiz?.questions && typeof quiz.questions === 'string') quiz.questions = JSON.parse(quiz.questions);
    res.json({ quiz });
  } catch (error) {
    console.error('upsertQuiz error:', error);
    res.status(500).json({ error: 'Failed to save quiz details', detail: error.message });
  }
}

// =============================================================================
// Training Records Management
// =============================================================================

export async function getTrainingRecords(req, res) {
  try {
    // OPT-IN PAGINATION (?page) — see utils/paging.js. KPI consumers keep the
    // legacy full-list call.
    const paging = parsePaging(req);
    let records, meta = {};
    if (paging.hasPageParam) {
      const countRow = await queryOne(`SELECT COUNT(*) AS total FROM TrainingRecord`, []);
      const total = Number(countRow?.total ?? 0);
      records = await query(`
        SELECT tr.*, u.fullName as employeeName, u.email as employeeEmail, u.employeeId
        FROM TrainingRecord tr
        LEFT JOIN \`User\` u ON tr.userId = u.id
        ORDER BY tr.requestedAt DESC
        LIMIT ${paging.pageSize} OFFSET ${paging.offset}
      `);
      meta = { page: paging.page, pageSize: paging.pageSize, total, hasMore: paging.page * paging.pageSize < total };
    } else {
      records = await query(`
        SELECT tr.*, u.fullName as employeeName, u.email as employeeEmail, u.employeeId
        FROM TrainingRecord tr
        LEFT JOIN \`User\` u ON tr.userId = u.id
        ORDER BY tr.requestedAt DESC
      `);
    }
    res.json({ records, ...meta });
  } catch (error) {
    console.error('getTrainingRecords error:', error);
    res.status(500).json({ error: 'Failed to retrieve training records' });
  }
}

export async function reviewTrainingRecord(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body; // 'APPROVED', 'REJECTED', 'ATTENDED'
    if (!['APPROVED', 'REJECTED', 'ATTENDED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    await query(
      `UPDATE TrainingRecord SET status = ?, attendedAt = ${status === 'ATTENDED' ? 'NOW()' : 'attendedAt'} WHERE id = ?`,
      [status, id]
    );
    const record = await queryOne(`SELECT * FROM TrainingRecord WHERE id = ?`, [id]);
    res.json({ record });
  } catch (error) {
    console.error('reviewTrainingRecord error:', error);
    res.status(500).json({ error: 'Failed to update training record status' });
  }
}

// =============================================================================
// Dynamic Meeting Types CRUD
// =============================================================================

export async function getMeetingTypes(req, res) {
  try {
    const systemDefaults = [
      { code: 'ORIENTATION', label: 'Orientation for New Employees' },
      { code: 'ORIENTATION_1ON1', label: '1 on 1 Orientation with Onboarding Partner' },
      { code: 'TARGET_SETTING', label: 'Target Setting Meeting' },
      { code: 'COACHING_1MO', label: '1st Month Coaching' },
      { code: 'COACHING_3MO', label: '3rd Month Coaching' },
      { code: 'COACHING_6MO', label: '6th Month Coaching' },
      { code: 'COACHING_1YR', label: '1st Year Coaching' },
      { code: 'OATH_TAKING', label: 'Oath Taking ceremony' }
    ];

    for (const d of systemDefaults) {
      await query(
        `INSERT IGNORE INTO CustomMeetingType (id, code, label, isSystem) VALUES (?, ?, ?, true)`,
        [genId(), d.code, d.label]
      ).catch(() => {});
    }

    const meetingTypes = await query(`SELECT * FROM CustomMeetingType ORDER BY isSystem DESC, createdAt ASC`);
    res.json({ meetingTypes });
  } catch (error) {
    console.error('getMeetingTypes error:', error);
    res.status(500).json({ error: 'Failed to retrieve meeting types' });
  }
}

export async function createMeetingType(req, res) {
  try {
    const { label } = req.body;
    if (!label || !label.trim()) {
      return res.status(400).json({ error: 'Label is required' });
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
    console.error('createMeetingType error:', error);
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
    console.error('deleteMeetingType error:', error);
    res.status(500).json({ error: 'Failed to delete meeting type' });
  }
}

// =============================================================================
// Supervisor Learning Video Carousel CRUD
// =============================================================================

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

// =============================================================================
// Employee Feedback Survey Responses & Export
// =============================================================================

export async function getFeedbackResponses(req, res) {
  try {
    // OPT-IN PAGINATION (?page) — see utils/paging.js.
    const paging = parsePaging(req);
    const fmt = r => ({
      ...r,
      responses: typeof r.responses === 'string' ? JSON.parse(r.responses) : (r.responses || {})
    });
    let formatted, meta = {};
    if (paging.hasPageParam) {
      const countRow = await queryOne(`SELECT COUNT(*) AS total FROM EmployeeFeedbackSurvey`, []);
      const total = Number(countRow?.total ?? 0);
      const rows = await query(`
        SELECT f.*, u.fullName as employeeName, u.email as employeeEmail, u.division
        FROM EmployeeFeedbackSurvey f
        LEFT JOIN \`User\` u ON f.userId = u.id
        ORDER BY f.submittedAt DESC
        LIMIT ${paging.pageSize} OFFSET ${paging.offset}
      `);
      formatted = rows.map(fmt);
      meta = { page: paging.page, pageSize: paging.pageSize, total, hasMore: paging.page * paging.pageSize < total };
    } else {
      const responses = await query(`
        SELECT f.*, u.fullName as employeeName, u.email as employeeEmail, u.division
        FROM EmployeeFeedbackSurvey f
        LEFT JOIN \`User\` u ON f.userId = u.id
        ORDER BY f.submittedAt DESC
      `);
      formatted = responses.map(fmt);
    }
    res.json({ responses: formatted, ...meta });
  } catch (error) {
    console.error('getFeedbackResponses error:', error);
    res.status(500).json({ error: 'Failed to retrieve feedback survey responses' });
  }
}

export async function exportFeedbackResponsesCsv(req, res) {
  try {
    const responses = await query(`
      SELECT f.*, u.fullName as employeeName, u.email as employeeEmail, u.employeeId, u.division
      FROM EmployeeFeedbackSurvey f
      LEFT JOIN \`User\` u ON f.userId = u.id
      ORDER BY f.submittedAt DESC
    `);

    const rows = [
      ['Submission ID', 'Employee Name', 'Employee ID', 'Email', 'Division', 'Submitted Date', 'Survey Responses JSON']
    ];

    for (const r of responses) {
      rows.push([
        r.id,
        `"${(r.employeeName || '').replace(/"/g, '""')}"`,
        `"${(r.employeeId || '').replace(/"/g, '""')}"`,
        `"${(r.employeeEmail || '').replace(/"/g, '""')}"`,
        `"${(r.division || '').replace(/"/g, '""')}"`,
        `"${r.submittedAt || ''}"`,
        `"${String(typeof r.responses === 'string' ? r.responses : JSON.stringify(r.responses || {})).replace(/"/g, '""')}"`
      ]);
    }

    const csvContent = rows.map(r => r.join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="DTI11_Onboarding_Feedback_${Date.now()}.csv"`);
    res.send(csvContent);
  } catch (error) {
    console.error('exportFeedbackResponsesCsv error:', error);
    res.status(500).json({ error: 'Failed to export feedback survey responses' });
  }
}

export async function getSupervisorTracker(req, res) {
  try {
    // OPT-IN PAGINATION (?page): page the SUPERVISORS (the outer cards, the
    // only dimension prone to slow growth) and scope employees/meetings/
    // submissions to that page's cards. Summary metrics stay global via
    // cheap COUNT queries + one global progress pass, matching legacy values.
    const paging = parsePaging(req);
    const supervisorWhere = `
       FROM \`User\` u
       WHERE u.role = 'SUPERVISOR' OR u.id IN (SELECT DISTINCT supervisorId FROM \`User\` WHERE supervisorId IS NOT NULL)`;

    let supervisorRows, totalSupervisors;
    if (paging.hasPageParam) {
      const [countRow, rows] = await Promise.all([
        queryOne(`SELECT COUNT(*) AS total ${supervisorWhere}`, []),
        query(
          `SELECT u.id, u.fullName, u.email, u.employeeId, u.division, u.officeLocation, u.createdAt
           ${supervisorWhere}
           ORDER BY u.fullName ASC
           LIMIT ${paging.pageSize} OFFSET ${paging.offset}`
        )
      ]);
      supervisorRows = rows;
      totalSupervisors = Number(countRow?.total ?? 0);
    } else {
      supervisorRows = await query(
        `SELECT u.id, u.fullName, u.email, u.employeeId, u.division, u.officeLocation, u.createdAt
         ${supervisorWhere}
         ORDER BY u.fullName ASC`,
        []
      );
      totalSupervisors = supervisorRows.length;
    }
    const supervisors = supervisorRows;
    const scopeIds = supervisors.map(s => s.id);

    // 2. Employees assigned to (paged, or all) supervisors
    const scoped = paging.hasPageParam;
    const scopeClause = scoped
      ? (scopeIds.length
        ? `AND u.supervisorId IN (${scopeIds.map(() => '?').join(',')})`
        : 'AND 1=0')
      : '';
    const employees = await query(
      `SELECT u.id, u.fullName, u.email, u.employeeId, u.division, u.supervisorId, ep.position, ep.dateHired,
              r.id as recordId, r.startDate, r.completedAt,
              p.id as phaseId, p.name as phaseName, p.\`order\` as phaseOrder
       FROM \`User\` u
       LEFT JOIN EmployeeProfile ep ON u.id = ep.userId
       LEFT JOIN OnboardingRecord r ON u.id = r.userId
       LEFT JOIN Phase p ON r.phaseId = p.id
       WHERE u.role = 'EMPLOYEE' AND u.supervisorId IS NOT NULL ${scopeClause}`,
      scoped ? scopeIds : []
    );

    // Global summary inputs (unchanged semantics vs the legacy full call)
    const menteesCountRow = await queryOne(
      `SELECT COUNT(*) AS count FROM \`User\` WHERE role='EMPLOYEE' AND supervisorId IS NOT NULL`, []);
    const totalAllMentees = Number(menteesCountRow?.count ?? 0);
    const allMenteeIdRows = await query(
      `SELECT id FROM \`User\` WHERE role='EMPLOYEE' AND supervisorId IS NOT NULL`, []);
    const progressMap = await computeProgressForUsers(allMenteeIdRows.map(e => e.id));
    const activeSupervisorsRows = await query(
      `SELECT supervisorId FROM \`User\` WHERE role='EMPLOYEE' AND supervisorId IS NOT NULL GROUP BY supervisorId`, []);
    const activeSupervisors = activeSupervisorsRows.length;
    const allMenteesProgSum = allMenteeIdRows.reduce((acc, e) => acc + (progressMap.get(e.id)?.progressPercent || 0), 0);
    const overallMenteesAvgProgress = totalAllMentees > 0 ? Math.round(allMenteesProgSum / totalAllMentees) : 0;

    const empIds = employees.map(e => e.id);

    // 3. Meetings relevant to the page's cards only (their direct meetings or
    // their mentees') — stats per card are unaffected; global totals below use
    // dedicated COUNTs so paging cannot skew them.
    let meetings = [];
    if (empIds.length > 0 || scopeIds.length > 0) {
      const conds = [];
      const meetParams = [];
      if (scopeIds.length > 0) {
        conds.push(`m.organizerId IN (${scopeIds.map(() => '?').join(',')})`);
        meetParams.push(...scopeIds);
      }
      if (empIds.length > 0) {
        conds.push(`m.employeeId IN (${empIds.map(() => '?').join(',')})`);
        meetParams.push(...empIds);
      }
      meetings = await query(
        `SELECT m.id, m.employeeId, m.organizerId, m.meetingType, m.scheduledAt, m.completedAt, m.status, m.notes,
                u.fullName as employeeName, u.email as employeeEmail
         FROM Meeting m
         LEFT JOIN \`User\` u ON m.employeeId = u.id
         ${conds.length ? `WHERE (${conds.join(' OR ')})` : ''}
         ORDER BY m.scheduledAt DESC`,
        meetParams
      );
    }

    // 4. Fetch submissions
    const submissions = empIds.length > 0 ? await query(
      `SELECT userId, status FROM RequirementSubmission WHERE userId IN (${empIds.map(() => '?').join(',')})`,
      empIds
    ) : [];

    // 5. Structure supervisor cards
    const supervisorStats = supervisors.map(sup => {
      const myMentees = employees.filter(e => e.supervisorId === sup.id).map(e => {
        const prog = progressMap.get(e.id) || { stepsComplete: 0, stepsTotal: 1, progressPercent: 0, isCompleted: false };
        const menteeMeetings = meetings.filter(m => m.employeeId === e.id && (m.organizerId === sup.id || !m.organizerId));
        const rawEmploymentDate = e.dateHired || e.startDate || e.createdAt;

        return {
          id: e.id,
          fullName: e.fullName,
          email: e.email,
          employeeId: e.employeeId,
          division: e.division || sup.division || 'Unassigned',
          position: e.position || 'Staff',
          startDate: rawEmploymentDate ? new Date(rawEmploymentDate).toLocaleDateString() : '—',
          rawStartDate: rawEmploymentDate,
          employmentDate: rawEmploymentDate ? new Date(rawEmploymentDate).toISOString() : null,
          completedAt: e.completedAt ? new Date(e.completedAt).toLocaleDateString() : null,
          currentPhase: e.phaseName || 'PREPARATION',
          stepsComplete: prog.stepsComplete,
          stepsTotal: prog.stepsTotal,
          progressPercent: prog.progressPercent,
          isCompleted: prog.isCompleted,
          meetingsCount: menteeMeetings.length,
          completedMeetingsCount: menteeMeetings.filter(m => m.status === 'COMPLETED' || m.completedAt !== null).length
        };
      });

      const menteesCount = myMentees.length;
      const completedMenteesCount = myMentees.filter(m => m.isCompleted).length;
      const inProgressMenteesCount = myMentees.filter(m => !m.isCompleted && m.progressPercent > 0).length;
      const notStartedMenteesCount = myMentees.filter(m => !m.isCompleted && m.progressPercent === 0).length;
      const totalProgSum = myMentees.reduce((acc, m) => acc + m.progressPercent, 0);
      const avgProgress = menteesCount > 0 ? Math.round(totalProgSum / menteesCount) : 0;

      // Supervisor meetings
      const myMeetings = meetings.filter(m => m.organizerId === sup.id || myMentees.some(mentee => mentee.id === m.employeeId));
      const completedMeetings = myMeetings.filter(m => m.status === 'COMPLETED' || m.completedAt !== null);
      const scheduledMeetings = myMeetings.filter(m => m.status === 'SCHEDULED' && !m.completedAt);
      const missedMeetings = myMeetings.filter(m => m.status === 'MISSED');
      const postponedMeetings = myMeetings.filter(m => m.status === 'POSTPONED');

      // Submissions
      const myMenteeIds = new Set(myMentees.map(m => m.id));
      const mySubmissions = submissions.filter(s => myMenteeIds.has(s.userId));
      const pendingReviews = mySubmissions.filter(s => s.status === 'PENDING').length;
      const approvedReviews = mySubmissions.filter(s => s.status === 'APPROVED').length;

      return {
        id: sup.id,
        fullName: sup.fullName,
        email: sup.email,
        employeeId: sup.employeeId,
        division: sup.division || 'Unassigned',
        officeLocation: sup.officeLocation || 'Regional Office',
        createdAt: sup.createdAt,
        menteesCount,
        completedMenteesCount,
        inProgressMenteesCount,
        notStartedMenteesCount,
        avgProgress,
        mentees: myMentees,
        meetingStats: {
          total: myMeetings.length,
          completed: completedMeetings.length,
          scheduled: scheduledMeetings.length,
          missed: missedMeetings.length,
          postponed: postponedMeetings.length
        },
        recentMeetings: myMeetings.slice(0, 10).map(m => ({
          id: m.id,
          employeeName: m.employeeName || 'Mentee',
          employeeEmail: m.employeeEmail,
          meetingType: m.meetingType,
          scheduledAt: m.scheduledAt,
          completedAt: m.completedAt,
          status: m.status,
          notes: m.notes
        })),
        submissionStats: {
          pending: pendingReviews,
          approved: approvedReviews
        }
      };
    });

    // Summary metrics — computed globally so paged responses still show the
    // same headline numbers the legacy full response produced.
    const [condCount, schedCount] = await Promise.all([
      queryOne(`SELECT COUNT(*) AS count FROM Meeting WHERE status = 'COMPLETED' OR completedAt IS NOT NULL`, []),
      queryOne(`SELECT COUNT(*) AS count FROM Meeting WHERE status = 'SCHEDULED' AND completedAt IS NULL`, [])
    ]);
    const totalMeetingsConducted = Number(condCount?.count ?? 0);
    const totalMeetingsScheduled = Number(schedCount?.count ?? 0);
    const activeSupervisorsCount = activeSupervisors;

    res.json({
      summary: {
        totalSupervisors,
        activeSupervisors: activeSupervisorsCount,
        totalMenteesAssigned: totalAllMentees,
        overallMenteesAvgProgress,
        totalMeetingsConducted,
        totalMeetingsScheduled
      },
      supervisors: supervisorStats,
      ...(paging.hasPageParam ? { page: paging.page, pageSize: paging.pageSize, hasMore: paging.page * paging.pageSize < totalSupervisors } : {})
    });
  } catch (error) {
    console.error('getSupervisorTracker error:', error);
    res.status(500).json({ error: 'Failed to fetch supervisor tracker data' });
  }
}

