import prisma from '../utils/db.js';
import { checkAndAdvancePhase } from '../services/phaseAdvancement.js';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';

export async function getSupervisees(req, res) {
  try {
    const supervisorId = req.user.userId;
    const userRole = req.user.role;
    const isFullAccess = userRole === 'ADMIN' || userRole === 'DEVELOPER';

    let supervisees = await prisma.user.findMany({
      where: isFullAccess ? { role: 'EMPLOYEE' } : { supervisorId, role: 'EMPLOYEE' },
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

    if (!isFullAccess && supervisees.length === 0) {
      // If 1:1 assignment exists and supervisor currently has 0 supervisees assigned, auto-assign an unassigned employee
      const unassigned = await prisma.user.findFirst({
        where: { role: 'EMPLOYEE', supervisorId: null }
      });
      if (unassigned) {
        await prisma.user.update({
          where: { id: unassigned.id },
          data: { supervisorId }
        });
        supervisees = await prisma.user.findMany({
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
      }
    }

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
      const completedMeetings = meetings.filter(m => m.employeeId === s.id && (m.completedAt !== null || m.status === 'COMPLETED')).length;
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
          orderBy: { order: 'asc' },
          include: { module: { select: { id: true, type: true } } }
        },
        criteria: true
      }
    });

    // Fetch all user context data
    const [submissions, milestones, meetings, journalCount, quizSubmissions] = await Promise.all([
      prisma.requirementSubmission.findMany({ where: { userId: id } }),
      prisma.milestone.findMany({ where: { userId: id } }),
      prisma.meeting.findMany({ where: { employeeId: id } }),
      prisma.journalEntry.count({ where: { userId: id } }),
      prisma.quizSubmission.findMany({
        where: { userId: id },
        include: { quiz: true }
      })
    ]);

    const userContext = {
      submissions: submissions.filter(s => s.status === 'APPROVED'),
      milestones,
      meetings: meetings.filter(m => m.completedAt !== null || m.status === 'COMPLETED'),
      journalCount
    };

    // Format checklist data per phase
    const formattedPhases = await Promise.all(phases.map(async phase => {
      const requirementsStatus = await Promise.all(phase.requirements.map(async req => {
        const sub = submissions.find(s => s.requirementId === req.id);

        // signedUrl generation moved to on-demand endpoint (/api/files/signed-url)

        return {
          id: req.id,
          submissionId: sub ? sub.id : null,
          title: req.title,
          type: req.type,
          moduleId: req.moduleId,
          moduleType: req.module?.type || null,
          status: sub ? sub.status : 'NOT_STARTED',
          feedback: sub?.feedback || null,
          filePath: sub?.filePath || null,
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
      checklist: formattedPhases,
      quizSubmissions
    });
  } catch (error) {
    console.error('getSuperviseeChecklist error:', error);
    res.status(500).json({ error: 'Failed to fetch checklist details' });
  }
}

async function canUserModifyMeeting(meeting, user) {
  if (!meeting) return false;
  if (user.role === 'ADMIN' || user.role === 'DEVELOPER') return true;
  if (meeting.organizerId === user.userId) return true;
  const employee = await prisma.user.findUnique({
    where: { id: meeting.employeeId },
    select: { supervisorId: true }
  });
  if (employee && employee.supervisorId === user.userId) return true;
  return false;
}

export async function getMeetings(req, res) {
  try {
    const userId = req.user.userId;
    const role = req.user.role;

    const supervisees = await prisma.user.findMany({
      where: { supervisorId: userId, role: 'EMPLOYEE' },
      select: { id: true }
    });
    const superviseeIds = supervisees.map(s => s.id);

    const whereClause = (role === 'ADMIN' || role === 'DEVELOPER')
      ? {}
      : {
          OR: [
            { organizerId: userId },
            { employeeId: { in: superviseeIds } }
          ]
        };

    const meetings = await prisma.meeting.findMany({
      where: whereClause,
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

    // Validate employee exists
    const employee = await prisma.user.findUnique({
      where: { id: employeeId }
    });

    if (!employee || employee.role !== 'EMPLOYEE') {
      return res.status(400).json({ error: 'Invalid employee ID' });
    }

    if (req.user.role !== 'ADMIN' && req.user.role !== 'DEVELOPER' && employee.supervisorId !== supervisorId) {
      return res.status(403).json({ error: 'Access denied: not your supervisee' });
    }

    // Create meeting
    const meeting = await prisma.meeting.create({
      data: {
        employeeId,
        organizerId: supervisorId,
        meetingType,
        scheduledAt: new Date(scheduledAt),
        status: 'SCHEDULED'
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

    const meeting = await prisma.meeting.findUnique({
      where: { id }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    const canModify = await canUserModifyMeeting(meeting, req.user);
    if (!canModify) {
      return res.status(403).json({ error: 'Access denied: you are not authorized to update this meeting' });
    }

    const updatedMeeting = await prisma.meeting.update({
      where: { id },
      data: { completedAt: new Date(), status: 'COMPLETED' }
    });

    // Trigger phase advancement service
    await checkAndAdvancePhase(meeting.employeeId);

    res.json({ meeting: updatedMeeting });
  } catch (error) {
    console.error('completeMeeting error:', error);
    res.status(500).json({ error: error.message || 'Failed to complete meeting' });
  }
}

export async function missMeeting(req, res) {
  try {
    const { id } = req.params;

    const meeting = await prisma.meeting.findUnique({
      where: { id }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    const canModify = await canUserModifyMeeting(meeting, req.user);
    if (!canModify) {
      return res.status(403).json({ error: 'Access denied: you are not authorized to update this meeting' });
    }

    const updatedMeeting = await prisma.meeting.update({
      where: { id },
      data: { status: 'MISSED', completedAt: null }
    });

    res.json({ meeting: updatedMeeting });
  } catch (error) {
    console.error('missMeeting error:', error);
    res.status(500).json({ error: error.message || 'Failed to mark meeting as missed' });
  }
}

export async function postponeMeeting(req, res) {
  try {
    const { id } = req.params;
    const { scheduledAt } = req.body;

    if (!scheduledAt) {
      return res.status(400).json({ error: 'New scheduledAt date is required' });
    }

    const meeting = await prisma.meeting.findUnique({
      where: { id }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    const canModify = await canUserModifyMeeting(meeting, req.user);
    if (!canModify) {
      return res.status(403).json({ error: 'Access denied: you are not authorized to update this meeting' });
    }

    const updatedMeeting = await prisma.meeting.update({
      where: { id },
      data: {
        scheduledAt: new Date(scheduledAt),
        status: 'POSTPONED',
        completedAt: null
      }
    });

    res.json({ meeting: updatedMeeting });
  } catch (error) {
    console.error('postponeMeeting error:', error);
    res.status(500).json({ error: error.message || 'Failed to postpone meeting' });
  }
}

export async function getSupervisorNotifications(req, res) {
  try {
    const supervisorId = req.user.userId;
    const userRole = req.user.role;
    const isFullAccess = userRole === 'ADMIN' || userRole === 'DEVELOPER';

    // Find all supervisees (or all employees for admin)
    const supervisees = await prisma.user.findMany({
      where: isFullAccess ? { role: 'EMPLOYEE' } : { supervisorId, role: 'EMPLOYEE' },
      select: { id: true, fullName: true }
    });

    if (supervisees.length === 0) {
      return res.json({ notifications: [] });
    }

    const superviseeIds = supervisees.map(s => s.id);
    const superviseeMap = {};
    supervisees.forEach(s => {
      superviseeMap[s.id] = s.fullName;
    });

    // Fetch submissions, quiz submissions, and module completions
    const [submissions, quizSubmissions, moduleProgress] = await Promise.all([
      // requirement submissions
      prisma.requirementSubmission.findMany({
        where: { userId: { in: superviseeIds } },
        orderBy: { submittedAt: 'desc' },
        take: 15,
        include: { requirement: { select: { title: true } } }
      }),
      // quiz submissions
      prisma.quizSubmission.findMany({
        where: { userId: { in: superviseeIds } },
        orderBy: { submittedAt: 'desc' },
        take: 15,
        include: { quiz: { select: { title: true } } }
      }),
      // completed modules
      prisma.userModuleProgress.findMany({
        where: { userId: { in: superviseeIds }, status: 'COMPLETED' },
        orderBy: { completedAt: 'desc' },
        take: 15,
        include: { module: { select: { title: true } } }
      })
    ]);

    const list = [];

    // Format requirement submissions
    submissions.forEach(sub => {
      if (sub.submittedAt) {
        list.push({
          text: `${superviseeMap[sub.userId]} uploaded a document: "${sub.requirement?.title || 'Requirement'}"`,
          time: new Date(sub.submittedAt).toLocaleString(),
          rawTime: new Date(sub.submittedAt),
          urgent: sub.status === 'PENDING'
        });
      }
    });

    // Format quiz submissions
    quizSubmissions.forEach(sub => {
      if (sub.submittedAt) {
        list.push({
          text: `${superviseeMap[sub.userId]} completed the quiz: "${sub.quiz?.title || 'Orientation Quiz'}" (Score: ${sub.score}%, ${sub.passed ? 'PASSED' : 'FAILED'})`,
          time: new Date(sub.submittedAt).toLocaleString(),
          rawTime: new Date(sub.submittedAt),
          urgent: false
        });
      }
    });

    // Format module completions
    moduleProgress.forEach(prog => {
      if (prog.completedAt) {
        list.push({
          text: `${superviseeMap[prog.userId]} completed onboarding module: "${prog.module?.title || 'Module'}"`,
          time: new Date(prog.completedAt).toLocaleString(),
          rawTime: new Date(prog.completedAt),
          urgent: false
        });
      }
    });

    // Sort by rawTime descending
    const sorted = list
      .sort((a, b) => b.rawTime - a.rawTime)
      .slice(0, 20)
      .map(n => ({ text: n.text, time: n.time, urgent: n.urgent }));

    res.json({ notifications: sorted });
  } catch (error) {
    console.error('getSupervisorNotifications error:', error);
    res.status(500).json({ error: 'Failed to fetch supervisor notifications' });
  }
}

export async function reviewSuperviseeSubmission(req, res) {
  try {
    const { id } = req.params;
    const { status, feedback } = req.body;
    const supervisorId = req.user.userId;
    const userRole = req.user.role;

    if (!status || !['APPROVED', 'REJECTED_NEEDS_REVISION'].includes(status)) {
      return res.status(400).json({ error: 'Valid status (APPROVED or REJECTED_NEEDS_REVISION) is required' });
    }

    const submission = await prisma.requirementSubmission.findUnique({
      where: { id },
      include: { user: true }
    });

    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    if (userRole === 'SUPERVISOR' && submission.user.supervisorId !== supervisorId) {
      return res.status(403).json({ error: 'Access denied: not your supervisee' });
    }

    const updated = await prisma.requirementSubmission.update({
      where: { id },
      data: {
        status,
        feedback: feedback || null,
        reviewedAt: new Date()
      }
    });

    // Automatically trigger phase evaluation on review completion
    await checkAndAdvancePhase(submission.userId);

    res.json({ submission: updated });
  } catch (error) {
    console.error('reviewSuperviseeSubmission error:', error);
    res.status(500).json({ error: 'Failed to review requirement submission' });
  }
}