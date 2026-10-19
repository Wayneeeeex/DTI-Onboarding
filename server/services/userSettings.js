import { query, queryOne, genId } from '../utils/db.js';

/**
 * UserSettings rows used to be created lazily, only when a user explicitly
 * saved a toggle in the Settings panel. That meant most accounts had no row at
 * all, and every reader (getSettings, getMe, login's 2FA check) had to guess
 * defaults. These helpers make the row self-healing so the Settings panel is
 * always backed by a real record.
 */

// Defaults match schema.sql / migrations/007. Booleans are stored as
// tinyint(1), which mysql2 returns as 0/1 — hence the !== false/0 checks.
const DEFAULTS = {
  emailNotifications: true,
  darkMode: false,
  timezone: 'Asia/Manila',
  twoFactorEnabled: true
};

export function shapeSettings(settings, userId) {
  const emailNotifications = settings ? (settings.emailNotifications !== false && settings.emailNotifications !== 0) : DEFAULTS.emailNotifications;
  const twoFactorEnabled = settings ? (settings.twoFactorEnabled !== false && settings.twoFactorEnabled !== 0) : DEFAULTS.twoFactorEnabled;
  return {
    id: settings?.id || null,
    userId,
    emailNotifications,
    twoFactorEnabled,
    darkMode: settings ? Boolean(settings.darkMode) : DEFAULTS.darkMode,
    timezone: settings?.timezone || DEFAULTS.timezone,
    // Legacy aliases the Settings frontend still reads.
    email: emailNotifications,
    twofa: twoFactorEnabled
  };
}

/**
 * Returns the user's settings row, creating it with defaults if missing.
 * INSERT IGNORE makes concurrent first-loads safe (UNIQUE userId).
 */
export async function ensureUserSettings(userId) {
  if (!userId) return null;
  const existing = await queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [userId]);
  if (existing) return existing;
  try {
    await query(
      `INSERT IGNORE INTO UserSettings (id, userId, emailNotifications, darkMode, timezone, twoFactorEnabled)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [genId(), userId, DEFAULTS.emailNotifications, DEFAULTS.darkMode, DEFAULTS.timezone, DEFAULTS.twoFactorEnabled]
    );
  } catch (error) {
    // Never let settings bookkeeping break the caller's real request.
    console.warn('[userSettings] ensure failed for', userId, '-', error.message);
    return null;
  }
  return queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [userId]);
}

export { DEFAULTS as USER_SETTINGS_DEFAULTS };