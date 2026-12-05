import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query, queryOne, genId } from '../utils/db.js';
import { storeRefreshToken, isRefreshTokenValid, revokeRefreshToken, retireRefreshToken, newTokenId, generateAccessToken, generateRefreshToken } from '../services/tokenService.js';
import { ensureUserSettings, shapeSettings } from '../services/userSettings.js';
import { resolveStartDate } from '../services/startDate.js';
import { computeProgressForUser } from '../services/progress.js';
import { sendTwoFactorOtpEmail } from '../services/emailService.js';
import { sessionCookieOptions } from '../services/sessionCookies.js';
import { sessions } from '../services/sessionService.js';
import { sessionDetails } from '../../shared/sessionPolicy.js';

const isProd = process.env.NODE_ENV === 'production';

async function issueSession(user, res) {
  const session = await sessions.create(user.id);
  const accessToken = generateAccessToken(user, res, session);
  const tokenId = newTokenId();
  await storeRefreshToken(user.id, tokenId, session.expiresAtMs);
  generateRefreshToken(user.id, tokenId, res, session);

  const userData = {
    employeeId: user.employeeId, id: user.id, fullName: user.fullName,
    email: user.email, role: user.role, mustChangePassword: user.mustChangePassword
  };

  // Symmetry with /auth/me: the session payload must carry the real settings
  // row too. Without this the Profile pills read "off" right after login even
  // though getSettings/getMe report them enabled.
  const sessionSettings = await ensureUserSettings(user.id);
  userData.settings = shapeSettings(sessionSettings, user.id);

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

  return { accessToken, token: accessToken, user: userData, session: sessionDetails(session) };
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
    const session = await sessions.get(decoded.userId, decoded.sessionId);
    if (!session) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    const isValid = await isRefreshTokenValid(decoded.userId, decoded.tokenId);
    if (!isValid) return res.status(401).json({ error: 'Invalid refresh token' });

    const user = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [decoded.userId]);
    if (!user || (user.role === 'DEVELOPER' && process.env.NODE_ENV === 'production')) {
      return res.status(401).json({ error: 'User no longer has access' });
    }
    await retireRefreshToken(decoded.userId, decoded.tokenId);
    const newToken = newTokenId();
    await storeRefreshToken(decoded.userId, newToken, session.expiresAtMs);
    generateRefreshToken(decoded.userId, newToken, res, session);

    const newAccessToken = generateAccessToken(user, res, session);
    res.json({ accessToken: newAccessToken, session: sessionDetails(session) });
  } catch (error) {
    if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }
    console.error('Session refresh error:', error);
    res.status(503).json({ error: 'Session refresh is temporarily unavailable. Please try again.' });
  }
}

export async function logout(req, res) {
  try {
    const { refreshToken } = req.cookies;
    if (refreshToken) {
      const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
      const decoded = jwt.verify(refreshToken, secret);
      await sessions.revoke(decoded.userId, decoded.sessionId);
      await revokeRefreshToken(decoded.userId, decoded.tokenId);
    }
  } catch {}
  res.clearCookie('refreshToken', sessionCookieOptions(req));
  res.clearCookie('accessToken', sessionCookieOptions(req));
  res.json({ message: 'Logged out successfully' });
}

export async function recordActivity(req, res) {
  try {
    const session = await sessions.touch(req.user.userId, req.user.sessionId);
    if (!session) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    res.json({ session: sessionDetails(session) });
  } catch (error) {
    console.error('Session activity error:', error.message);
    res.status(503).json({ error: 'Unable to update session activity. Please try again.' });
  }
}

export async function extendSession(req, res) {
  try {
    const session = await sessions.extend(req.user.userId, req.user.sessionId);
    if (!session) {
      return res.status(401).json({ error: 'Session cannot be extended. Please sign in again.' });
    }
    // The refresh-token row carries its own expiry and is otherwise refreshed
    // only on rotation; keep this session's token valid until the new deadline.
    const { refreshToken } = req.cookies || {};
    if (refreshToken) {
      try {
        const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
        const decoded = jwt.verify(refreshToken, secret);
        if (decoded.sessionId === req.user.sessionId && decoded.tokenId) {
          await storeRefreshToken(decoded.userId, decoded.tokenId, session.expiresAtMs);
        }
      } catch {
        // Rotation during the remaining access-token lifetime still picks up the new deadline.
      }
    }
    res.json({ session: sessionDetails(session) });
  } catch (error) {
    console.error('Session extension error:', error.message);
    res.status(503).json({ error: 'Unable to extend the session. Please try again.' });
  }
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

    res.json({ user: userData, session: sessionDetails(req.session) });
  } catch (error) {
    console.error('getMe error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function computeEmployeeProgress(userId) {
  // Thin alias kept so existing callers read clearly; the single source of
  // truth for the formula lives in services/progress.js so the supervisor view
  // cannot drift from the employee view again.
  return computeProgressForUser(userId);
}

export async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.userId;

    const user = await queryOne(`SELECT * FROM \`User\` WHERE id = ?`, [userId]);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Password changes are self-service only while this flag is set (the
    // forced first-login change). Afterwards, reset is admin-only: admins
    // issue a temp password that re-arms mustChangePassword, so this branch
    // is what makes the change endpoint unusable as a hidden self-service
    // path once the user has completed their first change.
    if (user.mustChangePassword !== true && user.mustChangePassword !== 1) {
      return res.status(403).json({ error: 'Password changes are handled by the system administrator. Please contact your admin.' });
    }

    // Mirrors the rules enforced client-side by ChangePasswordGate.jsx;
    // the UI checklist alone is bypassable so the policy also lives here.
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (!/[A-Z]/.test(newPassword)) {
      return res.status(400).json({ error: 'Password must include at least one uppercase letter.' });
    }
    if (!/[a-z]/.test(newPassword)) {
      return res.status(400).json({ error: 'Password must include at least one lowercase letter.' });
    }
    if (!/[0-9]/.test(newPassword)) {
      return res.status(400).json({ error: 'Password must include at least one number.' });
    }
    if (!/[^A-Za-z0-9]/.test(newPassword)) {
      return res.status(400).json({ error: 'Password must include at least one special character.' });
    }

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
