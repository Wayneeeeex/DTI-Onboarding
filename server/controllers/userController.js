import { query, queryOne, genId } from '../utils/db.js';

export async function getSettings(req, res) {
  try {
    const userId = req.user.userId;
    let settings = await queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [userId]);

    if (!settings) {
      settings = {
        emailNotifications: true,
        darkMode: false,
        timezone: 'Asia/Manila'
      };
    }

    res.json({ settings });
  } catch (error) {
    console.error('getSettings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
}

export async function updateSettings(req, res) {
  try {
    const userId = req.user.userId;
    const { emailNotifications, darkMode, timezone } = req.body.settings || req.body;

    const existing = await queryOne(`SELECT id FROM UserSettings WHERE userId = ?`, [userId]);
    if (existing) {
      const updates = [];
      const vals = [];
      if (emailNotifications !== undefined) { updates.push('emailNotifications = ?'); vals.push(Boolean(emailNotifications)); }
      if (darkMode !== undefined) { updates.push('darkMode = ?'); vals.push(Boolean(darkMode)); }
      if (timezone !== undefined) { updates.push('timezone = ?'); vals.push(String(timezone)); }

      if (updates.length) {
        vals.push(userId);
        await query(`UPDATE UserSettings SET ${updates.join(', ')} WHERE userId = ?`, vals);
      }
    } else {
      const id = genId();
      await query(
        `INSERT INTO UserSettings (id, userId, emailNotifications, darkMode, timezone) VALUES (?, ?, ?, ?, ?)`,
        [
          id,
          userId,
          emailNotifications !== undefined ? Boolean(emailNotifications) : true,
          darkMode !== undefined ? Boolean(darkMode) : false,
          timezone || 'Asia/Manila'
        ]
      );
    }

    const updated = await queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [userId]);
    res.json({ settings: updated });
  } catch (error) {
    console.error('updateSettings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
}
