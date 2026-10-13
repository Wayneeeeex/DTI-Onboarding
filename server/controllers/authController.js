import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query, queryOne, genId } from '../utils/db.js';
import { storeRefreshToken, isRefreshTokenValid, revokeRefreshToken, newTokenId, generateAccessToken, generateRefreshToken } from '../services/tokenService.js';
import { ensureUserSettings, shapeSettings } from '../services/userSettings.js';
import { resolveStartDate } from '../services/startDate.js';
import { sendTwoFactorOtpEmail } from '../services/emailService.js';

const isProd = process.env.NODE_ENV === 'production';

async function issueSession(user, res) {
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
    userData.startDate = resolveStartDate(user, record);
  }

  return { accessToken, token: accessToken, user: userData };
}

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

    // Check if 2FA via Email OTP is enabled for this user.
    // ensureUserSettings backfills the row if this account has never had one,
    // so the flag below always reflects a real stored value.
    const userSettings = await ensureUserSettings(user.id);

    const is2FA = userSettings ? (userSettings.twoFactorEnabled !== false && userSettings.twoFactorEnabled !== 0) : true;

    if (is2FA) {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await query(`DELETE FROM TwoFactorCode WHERE userId = ?`, [user.id]);
      await query(
        `INSERT INTO TwoFactorCode (id, userId, code, expiresAt) VALUES (?, ?, ?, ?)`,
        [genId(), user.id, code, expiresAt]
      );

      await sendTwoFactorOtpEmail({ to: user.email, fullName: user.fullName, code });

      const secret = process.env.JWT_SECRET || 'secret';
      const twoFactorToken = jwt.sign(
        { userId: user.id, isTwoFactorPending: true },
        secret,
        { expiresIn: '10m' }
      );

      const parts = user.email.split('@');
      const namePart = parts[0] || '';
      const domainPart = parts[1] || '';
      const maskedName = namePart.length <= 2
        ? namePart[0] + '*'
        : namePart[0] + '*'.repeat(Math.min(namePart.length - 2, 5)) + namePart[namePart.length - 1];
      const emailMasked = `${maskedName}@${domainPart}`;

      return res.json({
        requiresTwoFactor: true,
        twoFactorToken,
        emailMasked,
        ...(!isProd ? { devOtpCode: code } : {})
      });
    }

    const sessionData = await issueSession(user, res);
    res.json(sessionData);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function verifyTwoFactor(req, res) {
  try {
    const { twoFactorToken, code } = req.body;
    if (!twoFactorToken || !code) {
      return res.status(400).json({ error: 'Verification code and session token are required' });
    }

    const secret = process.env.JWT_SECRET || 'secret';
    let decoded;
    try {
      decoded = jwt.verify(twoFactorToken, secret);
    } catch (e) {
      return res.status(401).json({ error: 'Verification session has expired. Please sign in again.' });
    }

    if (!decoded.userId || !decoded.isTwoFactorPending) {
      return res.status(401).json({ error: 'Invalid verification session' });
    }

    const cleanCode = code.toString().trim().replace(/\s+/g, '');
    const record = await queryOne(
      `SELECT * FROM TwoFactorCode WHERE userId = ? AND code = ? AND expiresAt > NOW() ORDER BY createdAt DESC LIMIT 1`,
      [decoded.userId, cleanCode]
    );

    if (!record) {
      return res.status(400).json({ error: 'Invalid or expired verification code. Please check your email and try again.' });
    }

    await query(`DELETE FROM TwoFactorCode WHERE userId = ?`, [decoded.userId]);

    const user = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [decoded.userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.role === 'DEVELOPER' && isProd) {
      return res.status(401).json({ error: 'Developer accounts are disabled in production' });
    }

    const sessionData = await issueSession(user, res);
    res.json(sessionData);
  } catch (error) {
    console.error('verifyTwoFactor error:', error);
    res.status(500).json({ error: 'Failed to verify security code' });
  }
}

export async function resendTwoFactor(req, res) {
  try {
    const { twoFactorToken } = req.body;
    if (!twoFactorToken) {
      return res.status(400).json({ error: 'Session token is required' });
    }

    const secret = process.env.JWT_SECRET || 'secret';
    let decoded;
    try {
      decoded = jwt.verify(twoFactorToken, secret);
    } catch (e) {
      return res.status(401).json({ error: 'Verification session has expired. Please sign in again.' });
    }

    const user = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [decoded.userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await query(`DELETE FROM TwoFactorCode WHERE userId = ?`, [user.id]);
    await query(
      `INSERT INTO TwoFactorCode (id, userId, code, expiresAt) VALUES (?, ?, ?, ?)`,
      [genId(), user.id, code, expiresAt]
    );

    await sendTwoFactorOtpEmail({ to: user.email, fullName: user.fullName, code });

    res.json({
      success: true,
      message: 'A new security code has been sent to your email.',
      ...(!isProd ? { devOtpCode: code } : {})
    });
  } catch (error) {
    console.error('resendTwoFactor error:', error);
    res.status(500).json({ error: 'Failed to resend security code' });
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

    const [supervisor, peerPartner, record] = await Promise.all([
      user.supervisorId ? queryOne(`SELECT id, fullName, email FROM \`User\` WHERE id = ?`, [user.supervisorId]) : null,
      user.peerPartnerId ? queryOne(`SELECT id, fullName, email FROM \`User\` WHERE id = ?`, [user.peerPartnerId]) : null,
      queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [user.id])
    ]);

    // Self-heal so /auth/me always carries a real, complete settings object.
    const userSettings = await ensureUserSettings(user.id);

    const userData = {
      id: user.id, fullName: user.fullName, email: user.email,
      employeeId: user.employeeId, role: user.role, mustChangePassword: user.mustChangePassword,
      settings: shapeSettings(userSettings, user.id),
      supervisor: supervisor || null,
      peerPartner: peerPartner || null,
      onboardingRecord: record ? { startDate: record.startDate } : null
    };

    // Exposed for every role, not just employees: the Profile page and the
    // supervisor/admin views render the start date for whoever is looking at
    // the account, and hiding it behind a role check left admins/supervisors
    // with no value at all.
    userData.startDate = resolveStartDate(user, record);

    if (user.role === 'EMPLOYEE' || user.role === 'DEVELOPER') {
      let rec = record;
      if (!rec) {
        const firstPhase = await queryOne(`SELECT * FROM Phase WHERE isArchived = false ORDER BY \`order\` ASC LIMIT 1`, []);
        const recId = genId();
        await query(
          `INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?, ?, ?, ?, false)`,
          [recId, user.id, firstPhase?.id || null, user.startDate || new Date()]
        );
        rec = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [user.id]);
      }
      const progress = await computeEmployeeProgress(user.id);
      userData.stepsComplete = progress.stepsComplete;
      userData.stepsTotal = progress.stepsTotal;
      userData.progressPercent = progress.progressPercent;
      userData.startDate = resolveStartDate(user, rec);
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
    // Modules that are scheduled to open in the future are excluded: they are
    // not actionable yet, so leaving them in the denominator would cap the
    // employee below 100% for as long as the schedule runs.
    query(`SELECT id FROM OnboardingModule WHERE isArchived = false AND (openAt IS NULL OR openAt <= NOW())`, []),
    query(`SELECT id FROM Requirement WHERE isArchived = false`, []),
    query(`SELECT id FROM UserModuleProgress WHERE userId = ? AND status = 'COMPLETED'`, [userId]),
    query(`SELECT id FROM RequirementSubmission WHERE userId = ? AND status = 'APPROVED'`, [userId]),
    query(`SELECT id, completedAt, status FROM Meeting WHERE employeeId = ?`, [userId])
  ]);

  const completedModules = userProgress.length;
  const completedMeetings = meetings.filter(m => m.completedAt !== null || m.status === 'COMPLETED').length;
  const approvedSubmissions = submissions.length;
  // Every meeting assigned to the employee counts against them -- including
  // missed/postponed ones. Previously the denominator used completedMeetings,
  // so a finished meeting was added to both sides and meetings could never
  // drag the score down (the "stuck at 94%" report).
  const assignedMeetings = meetings.length;

  const stepsComplete = completedModules + completedMeetings + approvedSubmissions;
  const stepsTotal = allModules.length + allRequirements.length + assignedMeetings;

  // 100% only when there is genuinely nothing left: every actionable module
  // completed, every requirement approved, and every assigned meeting done.
  const everythingDone =
    stepsTotal > 0 &&
    completedModules >= allModules.length &&
    approvedSubmissions >= allRequirements.length &&
    completedMeetings >= assignedMeetings;

  if (record?.completedAt || everythingDone) {
    return { stepsComplete: stepsTotal, stepsTotal, progressPercent: 100 };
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
