import prisma from '../utils/db.js';

export async function getSettings(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { settings: true }
    });
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ settings: user.settings || {} });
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

    const updatedUser = await prisma.user.update({
      where: { id: req.user.userId },
      data: { settings }
    });

    res.json({ settings: updatedUser.settings });
  } catch (error) {
    console.error('updateSettings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
}
