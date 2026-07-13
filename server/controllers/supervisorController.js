import prisma from '../utils/db.js';
import { checkAndAdvancePhase } from '../services/phaseAdvancement.js';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';

export async function getSupervisees(req, res) {
  try {
    const supervisorId = req.user.userId;

    const supervisees = await prisma.user.findMany({
      where: { supervisorId, role: 'EMPLOYEE' },
      select: {
        id: true,
        fullName: true,
        email: true,
        employeeId: true,
        division: true,
        onboardingRecord: {
          select: {
            id: true,
            startDate: true,
            completedAt: true,
            phase: { select: { id: true, name: true, order: true } }
          }
        }
      }
    });

    if (supervisees.length === 0) {
      return res.json({ supervisees: [] });
    }

    const superviseeIds = supervisees.map(s => s.id);

    const [allModules, allRequirements, userProgress, submissions, meetings] = await Promise.all([
      prisma.onboardingModule.findMany({ where: { isArchived: false } }),
      prisma.requirement.findMany({ where: { isArchived: false } }),
      prisma.userModuleProgress.findMany({ where: { userId: { in: superviseeIds } } }),
      prisma.requirementSubmission.findMany({ where: { userId: { in: superviseeIds }, status: 'APPROVED' } }),
      prisma.meeting.findMany({ where: { employeeId: { in: superviseeIds } } })
    ]);

    const data = supervisees.map(s => {
      const completedModules = userProgress.filter(p => p.userId === s.id && p.status === 'COMPLETED').length;
      const completedMeetings = meetings.filter(m => m.employeeId === s.id && m.completedAt !== null).length;
      const approvedSubmissions = submissions.filter(sub => sub.userId === s.id).length;

      const stepsComplete = completedModules + completedMeetings + approvedSubmissions;
      const stepsTotal = allModules.length + allRequirements.length + meetings.filter(m => m.employeeId === s.id).length;

      const progressPercent = stepsTotal > 0 ? Math.round((stepsComplete / stepsTotal) * 100) : 0;

      return {
        id: s.id,
        fullName: s.fullName,
        email: s.email,
        employeeId: s.employeeId,
        division: s.division,
        startDate: s.onboardingRecord?.startDate ? new Date(s.onboardingRecord.startDate).toLocaleDateString() : null,
        completedAt: s.onboardingRecord?.completedAt ? new Date(s.onboardingRecord.completedAt).toLocaleDateString() : null,
        currentPhase: s.onboardingRecord?.phase?.name || 'PREPARATION',
        stepsComplete,
        stepsTotal,
        progressPercent
      };
    });

    res.json({ supervisees: data });
  } catch (error) {
    console.error('getSupervisees error:', error);
    res.status(500).json({ error: 'Failed to fetch supervisees' });
  }
}

export async function getSuperviseeChecklist(req, res) {
  try {
    const { id } = req.params;

    const supervisee = await prisma.user.findUnique({
      where: { id },
      include: {
        onboardingRecord: {
          include: { phase: true }
        }
      }
    });

    if (!supervisee) {
      return res.status(404).json({ error: 'Supervisee not found' });
    }

    if (req.user.role === 'SUPERVISOR' && supervisee.supervisorId !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied: not your supervisee' });
    }

    // Fetch all phases, ordered by order
    const phases = await prisma.phase.findMany({
      where: { isArchived: false },
      orderBy: { order: 'asc' },
      include: {
        requirements: {
          where: { isArchived: false },
          orderBy: { order: 'asc' }
        },
        criteria: true
      }
    });

    // Fetch all user context data
    const [submissions, milestones, meetings, journalCount] = await Promise.all([
      prisma.requirementSubmission.findMany({ where: { userId: id } }),
      prisma.milestone.findMany({ where: { userId: id } }),
      prisma.meeting.findMany({ where: { employeeId: id } }),
      prisma.journalEntry.count({ where: { userId: id } })
    ]);

    const userContext = { 
      submissions: submissions.filter(s => s.status === 'APPROVED'), 
      milestones, 
      meetings: meetings.filter(m => m.completedAt !== null), 
      journalCount 
    };

    // Format checklist data per phase
    const formattedPhases = await Promise.all(phases.map(async phase => {
      const requirementsStatus = await Promise.all(phase.requirements.map(async req => {
        const sub = submissions.find(s => s.requirementId === req.id);
        
        let signedUrl = null;
        if (sub?.filePath && supabaseAdmin) {
          try {
            const { data } = await supabaseAdmin.storage.from('onboarding').createSignedUrl(sub.filePath, 3600);
            signedUrl = data?.signedUrl || null;
          } catch (err) {
            console.warn("Failed to generate signed url for path:", sub.filePath, err);
          }
        }

        return {
          id: req.id,
          title: req.title,
          type: req.type,
          status: sub ? sub.status : 'NOT_STARTED',
          feedback: sub?.feedback || null,
          filePath: sub?.filePath || null,
          signedUrl,
          submittedAt: sub?.submittedAt || null,
          reviewedAt: sub?.reviewedAt || null
        };
      }));

      const criteriaStatus = phase.criteria.map(crit => {
        let isMet = false;
        let details = '';
        switch (crit.type) {
          case 'REQUIREMENT_APPROVED':
            isMet = userContext.submissions.some(sub => sub.requirementId === crit.targetRef);
            details = `Requirement ID: ${crit.targetRef}`;
            break;
          case 'MILESTONE_COMPLETED':
            isMet = milestones.some(ms => ms.type === crit.targetRef && ms.completedAt !== null);
            details = `Milestone: ${crit.targetRef}`;
            break;
          case 'MEETING_COMPLETED':
            isMet = userContext.meetings.some(m => m.meetingType === crit.targetRef);
            details = `Meeting: ${crit.targetRef}`;
            break;
          case 'JOURNAL_MIN_COUNT':
            isMet = journalCount >= (crit.minCount || 0);
            details = `Journals: ${journalCount} / ${crit.minCount}`;
            break;
        }

        return {
          id: crit.id,
          type: crit.type,
          targetRef: crit.targetRef,
          minCount: crit.minCount,
          isMet,
          details
        };
      });

      const completedReqs = requirementsStatus.filter(r => r.status === 'APPROVED').length;
      const totalReqs = requirementsStatus.length;
      const completedCrits = criteriaStatus.filter(c => c.isMet).length;
      const totalCrits = criteriaStatus.length;

      return {
        id: phase.id,
        name: phase.name,
        description: phase.description,
        order: phase.order,
        requirements: requirementsStatus,
        criteria: criteriaStatus,
        completedReqs,
        totalReqs,
        isCurrent: (supervisee.onboardingRecord?.phaseId || phases[0]?.id) === phase.id
      };
    }));

    res.json({
      supervisee: {
        id: supervisee.id,
        fullName: supervisee.fullName,
        email: supervisee.email,
        employeeId: supervisee.employeeId,
        division: supervisee.division,
        currentPhase: supervisee.onboardingRecord?.phase?.name || 'PREPARATION'
      },
      checklist: formattedPhases
    });
  } catch (error) {
    console.error('getSuperviseeChecklist error:', error);
    res.status(500).json({ error: 'Failed to fetch checklist details' });
  }
}

export async function getMeetings(req, res) {
  try {
    const organizerId = req.user.userId;
    const meetings = await prisma.meeting.findMany({
      where: { organizerId },
      orderBy: { scheduledAt: 'desc' },
      include: {
        employee: { select: { id: true, fullName: true, email: true } }
      }
    });
    res.json({ meetings });
  } catch (error) {
    console.error('getMeetings error:', error);
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
}

export async function scheduleMeeting(req, res) {
  try {
    const { employeeId, meetingType, scheduledAt } = req.body;
    const supervisorId = req.user.userId;

    // Validate employee exists and is supervisee
    const employee = await prisma.user.findUnique({
      where: { id: employeeId }
    });

    if (!employee || employee.role !== 'EMPLOYEE') {
      return res.status(400).json({ error: 'Invalid employee ID' });
    }

    if (employee.supervisorId !== supervisorId) {
      return res.status(403).json({ error: 'Access denied: not your supervisee' });
    }

    // Create meeting
    const meeting = await prisma.meeting.create({
      data: {
        employeeId,
        organizerId: supervisorId,
        meetingType,
        scheduledAt: new Date(scheduledAt)
      },
      include: {
        employee: { select: { fullName: true, email: true } }
      }
    });

    res.status(201).json({ meeting });
  } catch (error) {
    console.error('scheduleMeeting error:', error);
    res.status(500).json({ error: 'Failed to schedule meeting' });
  }
}

export async function completeMeeting(req, res) {
  try {
    const { id } = req.params;
    const supervisorId = req.user.userId;

    const meeting = await prisma.meeting.findUnique({
      where: { id }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    if (meeting.organizerId !== supervisorId) {
      return res.status(403).json({ error: 'Access denied: you are not the organizer of this meeting' });
    }

    const updatedMeeting = await prisma.meeting.update({
      where: { id },
      data: { completedAt: new Date() }
    });

    // Trigger phase advancement service
    await checkAndAdvancePhase(meeting.employeeId);

    res.json({ meeting: updatedMeeting });
  } catch (error) {
    console.error('completeMeeting error:', error);
    res.status(500).json({ error: 'Failed to complete meeting' });
  }
}
