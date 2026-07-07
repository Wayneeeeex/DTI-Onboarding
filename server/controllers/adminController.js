import prisma from '../utils/db.js';
import bcrypt from 'bcryptjs';

export async function createUser(req, res) {
  try {
    const { fullName, email, employeeId, password, role, mentorId } = req.body;
    
    // Hash password and enforce password change on first login
    const passwordHash = await bcrypt.hash(password, 10);
    
    const user = await prisma.user.create({
      data: {
        fullName,
        email,
        employeeId,
        passwordHash,
        role: role || 'EMPLOYEE',
        mustChangePassword: true,
        mentorId: mentorId || null
      },
      select: { id: true, fullName: true, email: true, role: true }
    });
    
    res.status(201).json({ user });
  } catch (error) {
    console.error('createUser error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
}

export async function getUsers(req, res) {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        employeeId: true,
        role: true,
        mentor: { select: { fullName: true } }
      }
    });
    res.json({ users });
  } catch (error) {
    console.error('getUsers error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
}

export async function assignMentor(req, res) {
  try {
    const { id } = req.params;
    const { mentorId } = req.body;
    
    // Ensure the mentor actually exists and is a MENTOR or ADMIN
    if (mentorId) {
      const mentor = await prisma.user.findUnique({ where: { id: mentorId } });
      if (!mentor || mentor.role === 'EMPLOYEE') {
        return res.status(400).json({ error: 'Invalid mentor selected' });
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: { mentorId },
      select: { id: true, fullName: true, mentor: { select: { fullName: true } } }
    });
    
    res.json({ user });
  } catch (error) {
    console.error('assignMentor error:', error);
    res.status(500).json({ error: 'Failed to assign mentor' });
  }
}
