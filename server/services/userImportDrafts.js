import { createHash } from 'node:crypto';
import { query, genId } from '../utils/db.js';
import { UserCreationError } from './userCreationValidation.js';
import { PDF_IMPORT_DRAFT_TTL_MS } from '../../shared/userImportPolicy.js';

export async function createUserImportDraft(user) {
  const now = Date.now();
  const draft = { id: genId(), expiresAt: now + PDF_IMPORT_DRAFT_TTL_MS, serverNow: now };
  await query(`INSERT INTO UserImportDraft (id, adminUserId, sessionId, createdAtMs, expiresAtMs)
    VALUES (?,?,?,?,?)`, [draft.id, user.userId, user.sessionId, now, draft.expiresAt]);
  return draft;
}

function confirmationHash(details) {
  const date = details.startDate;
  const calendarDate = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : null;
  return createHash('sha256').update(JSON.stringify({
    fullName: details.fullName, email: details.email, employeeId: details.employeeId,
    division: details.division, startDate: calendarDate, role: details.role
  })).digest('hex');
}

// Must be called inside the SAME transaction/connection as account creation.
export async function lockUserImportDraft(connection, context, details) {
  const [rows] = await connection.execute(`SELECT * FROM UserImportDraft
    WHERE id = ? AND adminUserId = ? AND sessionId = ? FOR UPDATE`,
  [context.id, context.adminUserId, context.sessionId]);
  const draft = rows[0];
  if (!draft) throw new UserCreationError('This PDF preview is unavailable. Scan the document again.', 404);
  const payloadHash = confirmationHash(details);
  if (draft.status === 'COMPLETED') {
    if (draft.payloadHash !== payloadHash) {
      throw new UserCreationError('This preview already created an account. It cannot create another account with different details.', 409);
    }
    const [users] = await connection.execute('SELECT id, fullName, email, role FROM `User` WHERE id = ?', [draft.createdUserId]);
    if (!users[0]) throw new UserCreationError('The account created from this preview is no longer available. This preview cannot be reused.', 409);
    return { user: users[0], payloadHash };
  }
  if (Number(draft.expiresAtMs) <= Date.now()) {
    throw new UserCreationError('This PDF preview expired. Scan the document again.', 410);
  }
  return { user: null, payloadHash };
}

export async function completeUserImportDraft(connection, id, userId, payloadHash) {
  await connection.execute(`UPDATE UserImportDraft SET status = 'COMPLETED', createdUserId = ?, payloadHash = ? WHERE id = ?`,
    [userId, payloadHash, id]);
}

export async function discardUserImportDraft(id, user) {
  await query(`DELETE FROM UserImportDraft WHERE id = ? AND adminUserId = ? AND sessionId = ? AND status = 'READY'`,
    [id, user.userId, user.sessionId]);
}

export function startUserImportCleanup() {
  const cleanup = async () => {
    try {
      const now = Date.now();
      await query(`DELETE FROM UserImportDraft WHERE (status = 'READY' AND expiresAtMs <= ?) OR createdAtMs <= ?`,
        [now, now - 24 * 60 * 60 * 1000]);
    } catch (error) {
      // The app must remain usable before the optional feature's migration.
      if (error.code !== 'ER_NO_SUCH_TABLE') console.warn('[userImport] Draft cleanup temporarily unavailable:', error.code || 'database error');
    }
  };
  const timer = setInterval(cleanup, 5 * 60 * 1000);
  timer.unref();
}
