import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../utils/db.js';
import { storeRefreshToken, isRefreshTokenValid, revokeRefreshToken, newTokenId } from '../services/tokenService.js';

const isProd = process.env.NODE_ENV === 'production';

export async function login(req, res) {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const accessToken = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '15m' }
    );

    const tokenId = newTokenId();
    const refreshToken = jwt.sign(
      { userId: user.id, tokenId },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    await storeRefreshToken(user.id, tokenId);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({ accessToken, user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function refresh(req, res) {
  try {
    const { refreshToken } = req.cookies;
    if (!refreshToken) {
      return res.status(401).json({ error: 'No refresh token provided' });
    }

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    const isValid = await isRefreshTokenValid(decoded.userId, decoded.tokenId);
    if (!isValid) {
      console.warn(`Attempted to use invalid/revoked refresh token: ${decoded.tokenId}`);
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    await revokeRefreshToken(decoded.userId, decoded.tokenId);

    const newToken = newTokenId();
    const newRefreshToken = jwt.sign(
      { userId: decoded.userId, tokenId: newToken },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    await storeRefreshToken(decoded.userId, newToken);

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user) {
      return res.status(401).json({ error: 'User no longer exists' });
    }

    const newAccessToken = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '15m' }
    );

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({ accessToken: newAccessToken });
  } catch (error) {
    console.error('Refresh error:', error);
    res.status(401).json({ error: 'Invalid or expired refresh token' });
  }
}

export async function logout(req, res) {
  try {
    const { refreshToken } = req.cookies;
    if (refreshToken) {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
      await revokeRefreshToken(decoded.userId, decoded.tokenId);
    }
    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out successfully' });
  }
}

export async function getMe(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true, fullName: true, email: true, employeeId: true, role: true, settings: true,
        mustChangePassword: true,
        supervisor: { select: { id: true, fullName: true, email: true } },
        peerPartner: { select: { id: true, fullName: true, email: true } },
        onboardingRecord: { select: { startDate: true } }
      }
    });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.role === 'EMPLOYEE') {
      const [allModules, allRequirements, userProgress, submissions, meetings] = await Promise.all([
        prisma.onboardingModule.findMany({ where: { isArchived: false } }),
        prisma.requirement.findMany({ where: { isArchived: false } }),
        prisma.userModuleProgress.findMany({ where: { userId: user.id } }),
        prisma.requirementSubmission.findMany({ where: { userId: user.id, status: 'APPROVED' } }),
        prisma.meeting.findMany({ where: { employeeId: user.id } })
      ]);

      const completedModules = userProgress.filter(p => p.status === 'COMPLETED').length;
      const completedMeetings = meetings.filter(m => m.completedAt !== null).length;
      const approvedSubmissions = submissions.length;

      const stepsComplete = completedModules + completedMeetings + approvedSubmissions;
      const stepsTotal = allModules.length + allRequirements.length + meetings.length;

      user.stepsComplete = stepsComplete;
      user.stepsTotal = stepsTotal;
      user.progressPercent = stepsTotal > 0 ? Math.round((stepsComplete / stepsTotal) * 100) : 0;
      user.startDate = user.onboardingRecord?.startDate ? new Date(user.onboardingRecord.startDate).toLocaleDateString() : null;
    }

    res.json({ user });
  } catch (error) {
    console.error('getMe error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.userId;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isValidPassword = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid current password' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false }
    });

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('changePassword error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
