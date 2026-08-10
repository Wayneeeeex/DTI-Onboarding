import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../utils/db.js';
import { storeRefreshToken, isRefreshTokenValid, revokeRefreshToken, newTokenId, generateAccessToken, generateRefreshToken } from '../services/tokenService.js';

const isProd = process.env.NODE_ENV === 'production';

export async function login(req, res) {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email ? email.trim().toLowerCase() : '';
    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: 'insensitive' }
      }
    });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.role === 'DEVELOPER' && process.env.NODE_ENV === 'production') {
      return res.status(401).json({ error: 'Developer accounts are disabled in production' });
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.role === 'DEVELOPER') {
      await ensureMockEmployeeForDeveloper(user.id);
    }

    const accessToken = generateAccessToken(user, res);
    const tokenId = newTokenId();
    const refreshToken = generateRefreshToken(user.id, tokenId, res);

    await storeRefreshToken(user.id, tokenId);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const userData = {
      employeeId: user.employeeId,
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword
    };

    if (user.role === 'EMPLOYEE' || user.role === 'DEVELOPER') {
      let record = await prisma.onboardingRecord.findUnique({ where: { userId: user.id } });
      if (!record) {
        const firstPhase = await prisma.phase.findFirst({
          where: { isArchived: false },
          orderBy: { order: 'asc' }
        });
        record = await prisma.onboardingRecord.create({
          data: {
            userId: user.id,
            phaseId: firstPhase ? firstPhase.id : null,
            startDate: new Date()
          }
        });
      }

      const progress = await computeEmployeeProgress(user.id);
      userData.stepsComplete = progress.stepsComplete;
      userData.stepsTotal = progress.stepsTotal;
      userData.progressPercent = progress.progressPercent;
      userData.startDate = record.startDate ? new Date(record.startDate).toLocaleDateString() : null;
    }

    res.json({ accessToken, user: userData });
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
    const newRefreshToken = generateRefreshToken(decoded.userId, newToken, res);

    await storeRefreshToken(decoded.userId, newToken);

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user) {
      return res.status(401).json({ error: 'User no longer exists' });
    }

    const newAccessToken = generateAccessToken(user, res);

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
    res.clearCookie('accessToken');
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.clearCookie('refreshToken');
    res.clearCookie('accessToken');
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

    if (user.role === 'DEVELOPER' && process.env.NODE_ENV === 'production') {
      return res.status(401).json({ error: 'Developer accounts are disabled in production' });
    }

    const userData = { ...user };
    if (user.role === 'EMPLOYEE' || user.role === 'DEVELOPER') {
      let record = await prisma.onboardingRecord.findUnique({
        where: { userId: user.id }
      });
      if (!record) {
        const firstPhase = await prisma.phase.findFirst({
          where: { isArchived: false },
          orderBy: { order: 'asc' }
        });
        record = await prisma.onboardingRecord.create({
          data: {
            userId: user.id,
            phaseId: firstPhase ? firstPhase.id : null,
            startDate: new Date()
          }
        });
      }

      const progress = await computeEmployeeProgress(user.id);
      userData.stepsComplete = progress.stepsComplete;
      userData.stepsTotal = progress.stepsTotal;
      userData.progressPercent = progress.progressPercent;
      userData.startDate = record.startDate ? new Date(record.startDate).toLocaleDateString() : null;
    }

    res.json({ user: userData });
  } catch (error) {
    console.error('getMe error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function computeEmployeeProgress(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const targetIds = [userId];
  if (user && user.role === 'DEVELOPER') {
    const mockEmployee = await prisma.user.findUnique({ where: { email: 'mock.employee@dev.local' } });
    if (mockEmployee) {
      targetIds.push(mockEmployee.id);
    }
  }

  const [allModules, allRequirements, userProgress, submissions, meetings] = await Promise.all([
    prisma.onboardingModule.findMany({ where: { isArchived: false } }),
    prisma.requirement.findMany({ where: { isArchived: false } }),
    prisma.userModuleProgress.findMany({ where: { userId: { in: targetIds }, status: 'COMPLETED' } }),
    prisma.requirementSubmission.findMany({ where: { userId: { in: targetIds }, status: 'APPROVED' } }),
    prisma.meeting.findMany({ where: { employeeId: { in: targetIds } } })
  ]);

  const completedModules = userProgress.length;
  const completedMeetings = meetings.filter(m => m.completedAt !== null).length;
  const approvedSubmissions = submissions.length;

  const stepsComplete = completedModules + completedMeetings + approvedSubmissions;
  const stepsTotal = allModules.length + allRequirements.length + meetings.length;

  const progressPercent = stepsTotal > 0 ? Math.round((stepsComplete / stepsTotal) * 100) : 0;
  return { stepsComplete, stepsTotal, progressPercent };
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

async function ensureMockEmployeeForDeveloper(developerId) {
  try {
    const mockEmail = 'mock.employee@dev.local';
    let mockEmployee = await prisma.user.findUnique({
      where: { email: mockEmail }
    });

    if (!mockEmployee) {
      const passwordHash = await bcrypt.hash('devpassword123', 10);
      mockEmployee = await prisma.user.create({
        data: {
          fullName: 'Mock Employee (QA)',
          email: mockEmail,
          employeeId: 'MOCK-001',
          passwordHash,
          role: 'EMPLOYEE',
          mustChangePassword: false,
          supervisorId: developerId
        }
      });
    } else {
      if (mockEmployee.supervisorId !== developerId) {
        mockEmployee = await prisma.user.update({
          where: { id: mockEmployee.id },
          data: { supervisorId: developerId }
        });
      }
    }

    let record = await prisma.onboardingRecord.findUnique({
      where: { userId: mockEmployee.id }
    });

    if (!record) {
      const firstPhase = await prisma.phase.findFirst({
        where: { isArchived: false },
        orderBy: { order: 'asc' }
      });
      record = await prisma.onboardingRecord.create({
        data: {
          userId: mockEmployee.id,
          phaseId: firstPhase ? firstPhase.id : null,
          startDate: new Date()
        }
      });
    }

    const firstModule = await prisma.onboardingModule.findFirst({
      where: { isArchived: false },
      orderBy: { order: 'asc' }
    });

    if (firstModule) {
      await prisma.userModuleProgress.upsert({
        where: { userId_moduleId: { userId: mockEmployee.id, moduleId: firstModule.id } },
        update: { status: 'COMPLETED', completedAt: new Date() },
        create: {
          userId: mockEmployee.id,
          moduleId: firstModule.id,
          status: 'COMPLETED',
          startedAt: new Date(),
          completedAt: new Date()
        }
      });
    }

    const existingMeeting = await prisma.meeting.findFirst({
      where: { employeeId: mockEmployee.id }
    });

    if (!existingMeeting) {
      await prisma.meeting.create({
        data: {
          employeeId: mockEmployee.id,
          organizerId: developerId,
          meetingType: 'ORIENTATION',
          scheduledAt: new Date(),
          completedAt: new Date()
        }
      });
    }

  } catch (err) {
    console.error('Error ensuring mock employee:', err);
  }
}


