import { query, queryOne } from '../utils/db.js';
import { ensureUserSettings, shapeSettings } from '../services/userSettings.js';

export async function getSettings(req, res) {
  try {
    const userId = req.user.userId;
    // Self-heal: create the row on first read so the Settings panel is always
    // backed by a real record rather than a guessed default.
    const settings = await ensureUserSettings(userId);
    res.json({ settings: shapeSettings(settings, userId) });
  } catch (error) {
    console.error('getSettings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
}

export async function updateSettings(req, res) {
  try {
    const userId = req.user.userId;
    const payload = req.body.settings || req.body;

    const emailVal = payload.emailNotifications !== undefined ? payload.emailNotifications : payload.email;
    const twofaVal = payload.twoFactorEnabled !== undefined ? payload.twoFactorEnabled : payload.twofa;
    const { darkMode, timezone } = payload;

    // Guarantee the row exists so this is always an UPDATE, never a
    // first-write race with a concurrent getSettings.
    await ensureUserSettings(userId);

    const updates = [];
    const vals = [];
    if (emailVal !== undefined) { updates.push('emailNotifications = ?'); vals.push(Boolean(emailVal)); }
    if (darkMode !== undefined) { updates.push('darkMode = ?'); vals.push(Boolean(darkMode)); }
    if (timezone !== undefined) { updates.push('timezone = ?'); vals.push(String(timezone)); }
    if (twofaVal !== undefined) { updates.push('twoFactorEnabled = ?'); vals.push(Boolean(twofaVal)); }

    if (updates.length) {
      vals.push(userId);
      await query(`UPDATE UserSettings SET ${updates.join(', ')} WHERE userId = ?`, vals);
    }

    const updated = await queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [userId]);
    res.json({ settings: shapeSettings(updated, userId) });
  } catch (error) {
    console.error('updateSettings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
}