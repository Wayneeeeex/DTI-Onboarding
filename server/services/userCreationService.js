import bcrypt from 'bcryptjs';
import { db, genId } from '../utils/db.js';
import { USER_SETTINGS_DEFAULTS } from './userSettings.js';
import { sendWelcomeEmail } from './emailService.js';
import { validateNewUserDetails, checkNewUserAvailability, userCreationDatabaseError, UserCreationError } from './userCreationValidation.js';
import { lockUserImportDraft, completeUserImportDraft } from './userImportDrafts.js';

// The single-account write path for manual creation and PDF confirmation.
// Callers must enforce authorization; this service never accepts a batch.
export async function createUserAccount(input, { importDraft } = {}) {
  const details = validateNewUserDetails(input);
  if (importDraft && details.role !== 'EMPLOYEE') throw new UserCreationError('PDF imports can create Employee accounts only.');
  if (!importDraft) await checkNewUserAvailability(details);
  // Do expensive hashing before holding a connection/transaction open.
  const passwordHash = await bcrypt.hash(details.password, 10);
  const connection = await db.getConnection();
  let transactionStarted = false;
  let discardConnection = false;
  let user;
  let replayed = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    let confirmation;
    if (importDraft) {
      confirmation = await lockUserImportDraft(connection, importDraft, details);
      if (confirmation.user) {
        user = confirmation.user;
        replayed = true;
      } else {
        await checkNewUserAvailability(details, async (sql, params) => {
          const [rows] = await connection.execute(sql, params);
          return rows[0] || null;
        });
      }
    }
    if (!replayed) {
      const id = genId();
      await connection.execute(
        `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, role, mustChangePassword, supervisorId, division, startDate, updatedAt)
         VALUES (?,?,?,?,?,?,true,?,?,?,NOW())`,
        [id, details.fullName, details.email, details.employeeId, passwordHash, details.role,
          details.supervisorId, details.division, details.startDate]
      );
      if (details.role === 'EMPLOYEE') {
        const [phases] = await connection.execute('SELECT id FROM Phase WHERE isArchived = false ORDER BY `order` ASC LIMIT 1', []);
        await connection.execute(
          'INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?,?,?,?,false)',
          [genId(), id, phases[0]?.id || null, details.startDate || new Date()]
        );
      }
      // Do not use the self-healing helper here: its best-effort error handling
      // and pool queries would allow an incomplete account outside this transaction.
      await connection.execute(
        `INSERT INTO UserSettings (id, userId, emailNotifications, darkMode, timezone, twoFactorEnabled)
         VALUES (?,?,?,?,?,?)`,
        [genId(), id, USER_SETTINGS_DEFAULTS.emailNotifications, USER_SETTINGS_DEFAULTS.darkMode,
          USER_SETTINGS_DEFAULTS.timezone, USER_SETTINGS_DEFAULTS.twoFactorEnabled]
      );
      const [users] = await connection.execute('SELECT id, fullName, email, role FROM `User` WHERE id = ?', [id]);
      user = users[0];
      if (!user) throw new Error('Created account could not be read within its transaction');
      if (importDraft) await completeUserImportDraft(connection, importDraft.id, id, confirmation.payloadHash);
    }
    await connection.commit();
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      try { await connection.rollback(); }
      catch (rollbackError) {
        // Never return a connection with an unknown transaction state to the pool.
        discardConnection = true;
        connection.destroy();
        console.error('[userCreation] Rollback failed:', rollbackError.message);
      }
    }
    throw userCreationDatabaseError(error);
  } finally {
    if (!discardConnection) connection.release();
  }

  // Email failure must never turn a committed account into an apparent creation
  // failure (which encourages duplicate retries). No email is sent on rollback.
  if (!replayed) void Promise.resolve().then(() => sendWelcomeEmail({
    to: details.email,
    employeeName: details.fullName,
    username: details.email,
    password: details.password
  })).then(result => {
    if (!result?.success) console.warn('[userCreation] Account created, but welcome email delivery failed for user:', user.id);
  }).catch(error => console.error('[userCreation] Welcome email dispatch failed for user:', user.id, '-', error.message));

  return replayed ? { user, replayed: true } : { user };
}
