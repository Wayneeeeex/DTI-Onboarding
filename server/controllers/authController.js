import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query, queryOne, genId } from '../utils/db.js';
import { storeRefreshToken, isRefreshTokenValid, revokeRefreshToken, newTokenId, generateAccessToken, generateRefreshToken } from '../services/tokenService.js';

const isProd = process.env.NODE_ENV === 'production';

export async function login(req, res) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email ? email.trim().toLowerCase() : '';

    const user = await queryOne(
      `SELECT * FROM \`User\` WHERE LOWER(email) = ? LIMIT 1`,
      [normalizedEmail]
    );

    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    if (user.role === 'DEVELOPER' && isProd) {
      return res.status(401).json({ error: 'Developer accounts are disabled in production' });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) return res.status(401).json({ error: 'Invalid credentials' });

    const accessToken = generateAccessToken(user, res);
    const tokenId = newTokenId();
    const refreshToken = generateRefreshToken(user.id, tokenId, res);
    await storeRefreshToken(user.id, tokenId);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true, secure: isProd, sameSite: isProd ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const userData = {
      employeeId: user.employeeId, id: user.id, fullName: user.fullName,
      email: user.email, role: user.role, mustChangePassword: user.mustChangePassword
    };

    if (user.role === 'EMPLOYEE' || user.role === 'DEVELOPER') {
      let record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [user.id]);
      if (!record) {
        const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
        const recId = genId();
        await query(
          `INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?, ?, ?, NOW(), false)`,
          [recId, user.id, firstPhase?.id || null]
        );
        record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [user.id]);
      }

      const progress = await computeEmployeeProgress(user.id);
      userData.stepsComplete = progress.stepsComplete;
      userData.stepsTotal = progress.stepsTotal;
      userData.progressPercent = progress.progressPercent;
      userData.startDate = record?.startDate ? new Date(record.startDate).toLocaleDateString() : null;
    }

    res.json({ accessToken, token: accessToken, user: userData });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function refresh(req, res) {
  try {
    const { refreshToken } = req.cookies;
    if (!refreshToken) return res.status(401).json({ error: 'No refresh token provided' });

    const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    const decoded = jwt.verify(refreshToken, secret);
    const isValid = await isRefreshTokenValid(decoded.userId, decoded.tokenId);
    if (!isValid) return res.status(401).json({ error: 'Invalid refresh token' });

    await revokeRefreshToken(decoded.userId, decoded.tokenId);
    const newToken = newTokenId();
    const newRefreshToken = generateRefreshToken(decoded.userId, newToken, res);
    await storeRefreshToken(decoded.userId, newToken);

    const user = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [decoded.userId]);
    if (!user) return res.status(401).json({ error: 'User no longer exists' });

    const newAccessToken = generateAccessToken(user, res);
    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true, secure: isProd, sameSite: isProd ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    res.json({ accessToken: newAccessToken });
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired refresh token' });
  }
}

export async function logout(req, res) {
  try {
    const { refreshToken } = req.cookies;
    if (refreshToken) {
      const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
      const decoded = jwt.verify(refreshToken, secret);
      await revokeRefreshToken(decoded.userId, decoded.tokenId);
    }
  } catch {}
  res.clearCookie('refreshToken');
  res.clearCookie('accessToken');
  res.json({ message: 'Logged out successfully' });
}

export async function getMe(req, res) {
  try {
    const user = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [req.user.userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.role === 'DEVELOPER' && isProd) {
      return res.status(401).json({ error: 'Developer accounts are disabled in production' });
    }

    const [supervisor, peerPartner, record, userSettings] = await Promise.all([
      user.supervisorId ? queryOne(`SELECT id, fullName, email FROM \`User\` WHERE id = ?`, [user.supervisorId]) : null,
      user.peerPartnerId ? queryOne(`SELECT id, fullName, email FROM \`User\` WHERE id = ?`, [user.peerPartnerId]) : null,
      queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [user.id]),
      queryOne(`SELECT * FROM UserSettings WHERE userId = ?`, [user.id])
    ]);

    const userData = {
      id: user.id, fullName: user.fullName, email: user.email,
      employeeId: user.employeeId, role: user.role, mustChangePassword: user.mustChangePassword,
      settings: userSettings || { emailNotifications: true, darkMode: false, timezone: 'Asia/Manila' },
      supervisor: supervisor || null,
      peerPartner: peerPartner || null,
      onboardingRecord: record ? { startDate: record.startDate } : null
    };

    if (user.role === 'EMPLOYEE' || user.role === 'DEVELOPER') {
      let rec = record;
      if (!rec) {
        const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
        const recId = genId();
        await query(
          `INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?, ?, ?, NOW(), false)`,
          [recId, user.id, firstPhase?.id || null]
        );
        rec = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [user.id]);
      }
      const progress = await computeEmployeeProgress(user.id);
      userData.stepsComplete = progress.stepsComplete;
      userData.stepsTotal = progress.stepsTotal;
      userData.progressPercent = progress.progressPercent;
      userData.startDate = rec?.startDate ? new Date(rec.startDate).toLocaleDateString() : null;
    }

    res.json({ user: userData });
  } catch (error) {
    console.error('getMe error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function computeEmployeeProgress(userId) {
  const [record, allModules, allRequirements, userProgress, submissions, meetings] = await Promise.all([
    queryOne(`SELECT completedAt FROM OnboardingRecord WHERE userId = ?`, [userId]),
    query(`SELECT id FROM OnboardingModule WHERE isArchived = false`, []),
    query(`SELECT id FROM Requirement WHERE isArchived = false`, []),
    query(`SELECT id FROM UserModuleProgress WHERE userId = ? AND status = 'COMPLETED'`, [userId]),
    query(`SELECT id FROM RequirementSubmission WHERE userId = ? AND status = 'APPROVED'`, [userId]),
    query(`SELECT id, completedAt, status FROM Meeting WHERE employeeId = ?`, [userId])
  ]);

  const completedModules = userProgress.length;
  const completedMeetings = meetings.filter(m => m.completedAt !== null || m.status === 'COMPLETED').length;
  const approvedSubmissions = submissions.length;

  let stepsComplete = completedModules + completedMeetings + approvedSubmissions;
  let stepsTotal = allModules.length + allRequirements.length + completedMeetings;

  // Root Cause Glitch Fix: If onboarding is officially completed or all modules & requirements are done
  if (record?.completedAt || (allModules.length > 0 && completedModules >= allModules.length && approvedSubmissions >= allRequirements.length)) {
    stepsTotal = Math.max(stepsTotal, stepsComplete);
    stepsComplete = stepsTotal;
    return { stepsComplete, stepsTotal, progressPercent: 100 };
  }

  const progressPercent = stepsTotal > 0 ? Math.min(100, Math.round((stepsComplete / stepsTotal) * 100)) : 0;
  return { stepsComplete, stepsTotal, progressPercent };
}

export async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.userId;

    const user = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) return res.status(401).json({ error: 'Invalid current password' });

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await query(`UPDATE \`User\` SET passwordHash = ?, mustChangePassword = false WHERE id = ?`, [passwordHash, userId]);

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('changePassword error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
