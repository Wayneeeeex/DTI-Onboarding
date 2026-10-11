import { query, queryOne, genId } from '../utils/db.js';

export async function getSettings(req, res) {
  try {
    const userId = req.user.userId;
    let settings = await queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [userId]);

    const emailNotifications = settings ? (settings.emailNotifications !== false && settings.emailNotifications !== 0) : true;
    const twoFactorEnabled = settings ? (settings.twoFactorEnabled !== false && settings.twoFactorEnabled !== 0) : true;
    const darkMode = settings ? Boolean(settings.darkMode) : false;
    const timezone = settings?.timezone || 'Asia/Manila';

    res.json({
      settings: {
        id: settings?.id,
        userId,
        emailNotifications,
        twoFactorEnabled,
        darkMode,
        timezone,
        email: emailNotifications,
        twofa: twoFactorEnabled
      }
    });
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

    const existing = await queryOne(`SELECT id FROM UserSettings WHERE userId = ?`, [userId]);
    if (existing) {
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
    } else {
      const id = genId();
      await query(
        `INSERT INTO UserSettings (id, userId, emailNotifications, darkMode, timezone, twoFactorEnabled) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          emailVal !== undefined ? Boolean(emailVal) : true,
          darkMode !== undefined ? Boolean(darkMode) : false,
          timezone || 'Asia/Manila',
          twofaVal !== undefined ? Boolean(twofaVal) : true
        ]
      );
    }

    const updated = await queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [userId]);
    const emailNotifications = updated ? (updated.emailNotifications !== false && updated.emailNotifications !== 0) : true;
    const twoFactorEnabled = updated ? (updated.twoFactorEnabled !== false && updated.twoFactorEnabled !== 0) : true;

    res.json({
      settings: {
        ...updated,
        emailNotifications: Boolean(emailNotifications),
        twoFactorEnabled: Boolean(twoFactorEnabled),
        darkMode: Boolean(updated?.darkMode),
        email: Boolean(emailNotifications),
        twofa: Boolean(twoFactorEnabled)
      }
    });
  } catch (error) {
    console.error('updateSettings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
}
