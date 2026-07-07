import prisma from '../utils/db.js';

// --- Employee (Mentee) Routes ---

export async function requestMeeting(req, res) {
  try {
    const menteeId = req.user.userId;
    const { scheduledAt, topic } = req.body;

    if (!scheduledAt) {
      return res.status(400).json({ error: 'scheduledAt is required' });
    }

    const user = await prisma.user.findUnique({ where: { id: menteeId } });
    if (!user.mentorId) {
      return res.status(400).json({ error: 'You do not have an assigned mentor.' });
    }

    const requestedDate = new Date(scheduledAt);

    // Double Booking Prevention
    // Check if the mentor already has an ACCEPTED meeting within 1 hour of this time
    const oneHourBefore = new Date(requestedDate.getTime() - 60 * 60 * 1000);
    const oneHourAfter = new Date(requestedDate.getTime() + 60 * 60 * 1000);

    const conflictingMeeting = await prisma.mentorshipMeeting.findFirst({
      where: {
        mentorId: user.mentorId,
        status: 'ACCEPTED',
        scheduledAt: {
          gte: oneHourBefore,
          lte: oneHourAfter
        }
      }
    });

    if (conflictingMeeting) {
      return res.status(409).json({ error: 'Mentor is already booked at this time' });
    }

    const meeting = await prisma.mentorshipMeeting.create({
      data: {
        menteeId,
        mentorId: user.mentorId,
        scheduledAt: requestedDate,
        topic,
        status: 'PENDING'
      }
    });

    res.status(201).json({ meeting });
  } catch (error) {
    console.error('requestMeeting error:', error);
    res.status(500).json({ error: 'Failed to request meeting' });
  }
}

export async function getMyMeetings(req, res) {
  try {
    const menteeId = req.user.userId;
    const meetings = await prisma.mentorshipMeeting.findMany({
      where: { menteeId },
      include: { mentor: { select: { fullName: true, email: true } } },
      orderBy: { scheduledAt: 'asc' }
    });
    res.json({ meetings });
  } catch (error) {
    console.error('getMyMeetings error:', error);
    res.status(500).json({ error: 'Failed to fetch your meetings' });
  }
}

// --- Mentor Routes ---

export async function getMentorMeetings(req, res) {
  try {
    const mentorId = req.user.userId;
    const meetings = await prisma.mentorshipMeeting.findMany({
      where: { mentorId },
      include: { mentee: { select: { fullName: true, email: true } } },
      orderBy: { scheduledAt: 'asc' }
    });
    res.json({ meetings });
  } catch (error) {
    console.error('getMentorMeetings error:', error);
    res.status(500).json({ error: 'Failed to fetch mentor meetings' });
  }
}

export async function updateMeetingStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const mentorId = req.user.userId;

    const existingMeeting = await prisma.mentorshipMeeting.findUnique({ where: { id } });
    if (!existingMeeting || existingMeeting.mentorId !== mentorId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Double Booking Prevention if they are Accepting a pending request
    if (status === 'ACCEPTED') {
      const oneHourBefore = new Date(existingMeeting.scheduledAt.getTime() - 60 * 60 * 1000);
      const oneHourAfter = new Date(existingMeeting.scheduledAt.getTime() + 60 * 60 * 1000);

      const conflict = await prisma.mentorshipMeeting.findFirst({
        where: {
          mentorId,
          status: 'ACCEPTED',
          id: { not: id }, // Don't match the current one if it somehow got in
          scheduledAt: { gte: oneHourBefore, lte: oneHourAfter }
        }
      });

      if (conflict) {
        return res.status(409).json({ error: 'You already have an accepted meeting at this time.' });
      }
    }

    const meeting = await prisma.mentorshipMeeting.update({
      where: { id },
      data: { status }
    });

    res.json({ meeting });
  } catch (error) {
    console.error('updateMeetingStatus error:', error);
    res.status(500).json({ error: 'Failed to update meeting' });
  }
}
