import { query, queryOne } from '../utils/db.js';

export async function getSettings(req, res) {
  try {
    const user = await queryOne(`SELECT settings FROM \`User\` WHERE id = ?`, [req.user.userId]);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    let settings = user.settings;
    if (typeof settings === 'string') {
      try { settings = JSON.parse(settings); } catch {}
    }

    res.json({ settings: settings || {} });
  } catch (error) {
    console.error('getSettings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
}

export async function updateSettings(req, res) {
  try {
    const { settings } = req.body;

    if (!settings) {
      return res.status(400).json({ error: 'No settings provided' });
    }

    const settingsJson = typeof settings === 'object' ? JSON.stringify(settings) : settings;
    await query(`UPDATE \`User\` SET settings = ? WHERE id = ?`, [settingsJson, req.user.userId]);

    res.json({ settings });
  } catch (error) {
    console.error('updateSettings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
}
