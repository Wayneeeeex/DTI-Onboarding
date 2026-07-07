import prisma from '../utils/db.js';

// --- Employee/Mentee Routes ---

export async function requestAdvice(req, res) {
  try {
    const menteeId = req.user.userId;
    const { message } = req.body;

    const user = await prisma.user.findUnique({ where: { id: menteeId } });
    if (!user.mentorId) {
      return res.status(400).json({ error: 'You do not have an assigned mentor.' });
    }

    const adviceRequest = await prisma.adviceRequest.create({
      data: {
        menteeId,
        mentorId: user.mentorId,
        message
      }
    });

    res.status(201).json({ adviceRequest });
  } catch (error) {
    console.error('requestAdvice error:', error);
    res.status(500).json({ error: 'Failed to create advice request' });
  }
}

// --- Mentor Routes ---

export async function getMentorRequests(req, res) {
  try {
    const mentorId = req.user.userId;
    
    // Only fetch requests assigned specifically to this mentor
    const requests = await prisma.adviceRequest.findMany({
      where: { mentorId },
      include: {
        mentee: { select: { fullName: true, email: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ requests });
  } catch (error) {
    console.error('getMentorRequests error:', error);
    res.status(500).json({ error: 'Failed to fetch advice requests' });
  }
}

export async function resolveRequest(req, res) {
  try {
    const { id } = req.params;
    const mentorId = req.user.userId;

    // Verify ownership before updating
    const existingReq = await prisma.adviceRequest.findUnique({ where: { id } });
    if (!existingReq || existingReq.mentorId !== mentorId) {
      return res.status(403).json({ error: 'Forbidden: Request not assigned to you' });
    }

    const updatedRequest = await prisma.adviceRequest.update({
      where: { id },
      data: {
        status: 'RESOLVED',
        resolvedAt: new Date()
      }
    });

    res.json({ adviceRequest: updatedRequest });
  } catch (error) {
    console.error('resolveRequest error:', error);
    res.status(500).json({ error: 'Failed to resolve advice request' });
  }
}
