import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../utils/db.js';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';
import { checkAndAdvancePhase } from '../services/phaseAdvancement.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function updateProfile(req, res) {
  try {
    const userId = req.user.userId;
    const { division, officeLocation, fullName } = req.body;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(division !== undefined ? { division } : {}),
        ...(officeLocation !== undefined ? { officeLocation } : {}),
        ...(fullName !== undefined ? { fullName } : {})
      }
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('updateProfile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
}

export async function getOnboardingKit(req, res) {
  try {
    const userId = req.user.userId;
    const kitFiles = await prisma.onboardingKitFile.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ kitFiles });
  } catch (error) {
    console.error('getOnboardingKit error:', error);
    res.status(500).json({ error: 'Failed to fetch onboarding kit' });
  }
}

export async function getChecklistPdf(req, res) {
  try {
    // Stub for PDF generation
    res.json({ message: 'Checklist PDF generated successfully', pdfUrl: 'https://stub-pdf-url.com/checklist.pdf' });
  } catch (error) {
    console.error('getChecklistPdf error:', error);
    res.status(500).json({ error: 'Failed to generate checklist PDF' });
  }
}

export async function getCertificatePdf(req, res) {
  try {
    const userId = req.user.userId;
    const record = await prisma.onboardingRecord.findUnique({
      where: { userId }
    });

    if (!record?.completedAt) {
      return res.status(403).json({ error: 'Onboarding is not yet complete. Certificate locked.' });
    }

    // Stub for PDF generation
    res.json({ message: 'Certificate PDF generated successfully', pdfUrl: 'https://stub-pdf-url.com/certificate.pdf' });
  } catch (error) {
    console.error('getCertificatePdf error:', error);
    res.status(500).json({ error: 'Failed to generate certificate PDF' });
  }
}

export async function getChecklist(req, res) {
  try {
    const userId = req.user.userId;

    const employee = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        onboardingRecord: {
          include: { phase: true }
        }
      }
    });

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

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

    const targetIds = [userId];
    if (req.user.role === 'DEVELOPER') {
      const mockEmployee = await prisma.user.findUnique({ where: { email: 'mock.employee@dev.local' } });
      if (mockEmployee) {
        targetIds.push(mockEmployee.id);
      }
    }

    const [submissions, milestones, meetings, journalCount] = await Promise.all([
      prisma.requirementSubmission.findMany({ where: { userId: { in: targetIds } } }),
      prisma.milestone.findMany({ where: { userId: { in: targetIds } } }),
      prisma.meeting.findMany({ where: { employeeId: { in: targetIds } } }),
      prisma.journalEntry.count({ where: { userId: { in: targetIds } } })
    ]);

    const userContext = { 
      submissions: submissions.filter(s => s.status === 'APPROVED'), 
      milestones, 
      meetings: meetings.filter(m => m.completedAt !== null), 
      journalCount 
    };

    const formattedPhases = await Promise.all(phases.map(async phase => {
      const requirementsStatus = await Promise.all(phase.requirements.map(async req => {
        const sub = submissions.find(s => s.requirementId === req.id);
        
        // signedUrl generation moved to on-demand endpoint (/api/files/signed-url)

        return {
          id: req.id,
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
        isCurrent: (employee.onboardingRecord?.phaseId || phases[0]?.id) === phase.id
      };
    }));

    res.json({
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        email: employee.email,
        employeeId: employee.employeeId,
        division: employee.division,
        currentPhase: employee.onboardingRecord?.phase?.name || 'PREPARATION'
      },
      checklist: formattedPhases
    });
  } catch (error) {
    console.error('getChecklist error:', error);
    res.status(500).json({ error: 'Failed to fetch checklist details' });
  }
}

export async function generateRequirementUploadUrl(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { fileName } = req.body;

    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required' });
    }

    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `requirements/${userId}/${id}/${Date.now()}_${safeFileName}`;

    if (!supabaseAdmin) {
      return res.json({ fallback: true, path: filePath });
    }

    const { data, error } = await supabaseAdmin
      .storage
      .from('onboarding')
      .createSignedUploadUrl(filePath);

    if (error || !data?.signedUrl) {
      console.warn('Supabase signed URL generation notice:', error?.message);
      return res.json({ fallback: true, path: filePath });
    }

    res.json({ uploadUrl: data.signedUrl, path: filePath });
  } catch (error) {
    console.warn('generateRequirementUploadUrl fallback notice:', error.message);
    res.json({ fallback: true });
  }
}

export async function uploadRequirementFile(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { fileName, fileData } = req.body;

    if (!fileName || !fileData) {
      return res.status(400).json({ error: 'fileName and fileData (base64) are required' });
    }

    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const relDir = path.join('uploads', 'requirements');
    const fullDir = path.join(__dirname, '../../public', relDir);

    await fs.promises.mkdir(fullDir, { recursive: true });

    const filenameWithTimestamp = `${userId}_${id}_${Date.now()}_${safeFileName}`;
    const fullPath = path.join(fullDir, filenameWithTimestamp);
    const base64Data = fileData.replace(/^data:[^;]+;base64,/, '');

    await fs.promises.writeFile(fullPath, base64Data, 'base64');

    const filePath = `/uploads/requirements/${filenameWithTimestamp}`;

    const submission = await prisma.requirementSubmission.upsert({
      where: { requirementId_userId: { requirementId: id, userId } },
      update: {
        status: 'PENDING',
        filePath,
        feedback: null,
        submittedAt: new Date()
      },
      create: {
        requirementId: id,
        userId,
        status: 'PENDING',
        filePath,
        submittedAt: new Date()
      }
    });

    res.json({ message: 'File uploaded and submitted successfully', path: filePath, submission });
  } catch (error) {
    console.error('uploadRequirementFile error:', error);
    res.status(500).json({ error: error.message || 'Failed to upload file' });
  }
}

export async function submitRequirement(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { filePath } = req.body;

    if (!filePath) {
      return res.status(400).json({ error: 'filePath is required' });
    }

    const submission = await prisma.requirementSubmission.upsert({
      where: { requirementId_userId: { requirementId: id, userId } },
      update: {
        status: 'PENDING',
        filePath,
        feedback: null,
        submittedAt: new Date()
      },
      create: {
        requirementId: id,
        userId,
        status: 'PENDING',
        filePath,
        submittedAt: new Date()
      }
    });

    // Proactively call phase advancement
    await checkAndAdvancePhase(userId);

    res.json({ submission });
  } catch (error) {
    console.error('submitRequirement error:', error);
    res.status(500).json({ error: 'Failed to submit requirement' });
  }
}

export async function submitJournal(req, res) {
  try {
    const userId = req.user.userId;
    const { content, phaseId } = req.body;

    if (!content) {
      return res.status(400).json({ error: 'content is required' });
    }

    let resolvedPhaseId = phaseId;
    if (!resolvedPhaseId) {
      const record = await prisma.onboardingRecord.findUnique({ where: { userId } });
      if (!record || !record.phaseId) {
        return res.status(400).json({ error: 'Employee is not placed in any phase currently.' });
      }
      resolvedPhaseId = record.phaseId;
    }

    const journal = await prisma.journalEntry.create({
      data: {
        userId,
        content,
        phaseId: resolvedPhaseId
      }
    });

    // Check phase advancement
    await checkAndAdvancePhase(userId);

    res.status(201).json({ journal });
  } catch (error) {
    console.error('submitJournal error:', error);
    res.status(500).json({ error: 'Failed to submit journal entry' });
  }
}

export async function getJournals(req, res) {
  try {
    const userId = req.user.userId;
    const journals = await prisma.journalEntry.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        phase: { select: { name: true } }
      }
    });
    res.json({ journals });
  } catch (error) {
    console.error('getJournals error:', error);
    res.status(500).json({ error: 'Failed to fetch journals' });
  }
}

export async function getQuiz(req, res) {
  try {
    const { id } = req.params;
    let quiz = await prisma.quiz.findUnique({
      where: { id }
    });

    if (!quiz) {
      // Mock/Default quiz for safety if database hasn't been seeded with this specific ID
      quiz = {
        id,
        title: "DTI Region XI General Orientation Quiz",
        questions: [
          {
            question: "What is DTI Region XI's primary focus?",
            options: [
              "Promoting trade, industry, and investment in Davao Region",
              "Agricultural exports regulation",
              "Public works development",
              "Tourism marketing only"
            ],
            answerIndex: 0
          },
          {
            question: "Which office is responsible for processing business name registration certificates?",
            options: [
              "DTI Consumer Protection Division",
              "Securities and Exchange Commission (SEC)",
              "DTI Provincial Offices / Negosyo Centers",
              "Bureau of Internal Revenue"
            ],
            answerIndex: 2
          },
          {
            question: "What does the 'Kapatid Mentor ME' program aim to accomplish?",
            options: [
              "Assist micro and small enterprises scale up through coaching",
              "Provide agricultural subsidies",
              "Issue business loans directly",
              "Provide student grants"
            ],
            answerIndex: 0
          }
        ]
      };
    }

    res.json({ quiz });
  } catch (error) {
    console.error('getQuiz error:', error);
    res.status(500).json({ error: 'Failed to fetch quiz details' });
  }
}

export async function submitQuiz(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;
    const { answers } = req.body;

    if (!answers) {
      return res.status(400).json({ error: 'answers field is required' });
    }

    let quiz = await prisma.quiz.findUnique({
      where: { id }
    });

    let questions = [];
    if (quiz) {
      questions = quiz.questions || [];
    } else {
      // Default fallback quiz questions
      questions = [
        {
          question: "What is DTI Region XI's primary focus?",
          options: [
            "Promoting trade, industry, and investment in Davao Region",
            "Agricultural exports regulation",
            "Public works development",
            "Tourism marketing only"
          ],
          answerIndex: 0
        },
        {
          question: "Which office is responsible for processing business name registration certificates?",
          options: [
            "DTI Consumer Protection Division",
            "Securities and Exchange Commission (SEC)",
            "DTI Provincial Offices / Negosyo Centers",
            "Bureau of Internal Revenue"
          ],
          answerIndex: 2
        },
        {
          question: "What does the 'Kapatid Mentor ME' program aim to accomplish?",
          options: [
            "Assist micro and small enterprises scale up through coaching",
            "Provide agricultural subsidies",
            "Issue business loans directly",
            "Provide student grants"
          ],
          answerIndex: 0
        }
      ];
    }

    let correct = 0;
    questions.forEach((q, idx) => {
      const employeeAns = answers[idx];
      if (q.type === 'multiple-choice' || !q.type) {
        if (Number(employeeAns) === Number(q.answerIndex)) {
          correct++;
        }
      } else {
        // text question: check value
        if (employeeAns && q.correctAnswerText && String(employeeAns).trim().toLowerCase() === String(q.correctAnswerText).trim().toLowerCase()) {
          correct++;
        }
      }
    });

    const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 100;
    const passed = score >= 70;

    // Create the Quiz record if it didn't exist to make foreign key relation succeed
    if (!quiz) {
      quiz = await prisma.quiz.create({
        data: {
          id,
          title: "DTI Region XI General Orientation Quiz",
          questions: questions
        }
      });
    }

    // Upsert or create submission
    const submission = await prisma.quizSubmission.create({
      data: {
        quizId: id,
        userId,
        score,
        passed,
        answers: answers
      }
    });

    if (passed) {
      // Update module progress to COMPLETED
      await prisma.userModuleProgress.upsert({
        where: { userId_moduleId: { userId, moduleId: id } },
        update: { status: 'COMPLETED', completedAt: new Date() },
        create: { userId, moduleId: id, status: 'COMPLETED', completedAt: new Date() }
      });

      // Find the requirement of type MODULE_COMPLETION linked to this module
      const reqLink = await prisma.requirement.findFirst({
        where: { moduleId: id, type: 'MODULE_COMPLETION', isArchived: false }
      });

      if (reqLink) {
        await prisma.requirementSubmission.upsert({
          where: { requirementId_userId: { requirementId: reqLink.id, userId } },
          update: { status: 'APPROVED', reviewedAt: new Date(), feedback: 'Auto-approved upon quiz completion' },
          create: { requirementId: reqLink.id, userId, status: 'APPROVED', reviewedAt: new Date(), feedback: 'Auto-approved upon quiz completion' }
        });
      }
    }

    // Check phase advancement
    await checkAndAdvancePhase(userId);

    res.status(201).json({ submission });
  } catch (error) {
    console.error('submitQuiz error:', error.message, '| code:', error.code);
    res.status(500).json({ error: 'Failed to submit quiz score', detail: error.message });
  }
}

export async function requestTraining(req, res) {
  try {
    const userId = req.user.userId;
    const { title } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Training title is required' });
    }

    const userExists = await prisma.user.findUnique({ where: { id: userId } });
    if (!userExists) {
      return res.status(404).json({ error: 'User profile not found. Please log in again.' });
    }

    const training = await prisma.trainingRecord.create({
      data: {
        userId,
        title: title.trim(),
        status: "REQUESTED"
      }
    });

    res.status(201).json({ training });
  } catch (error) {
    console.error('requestTraining error:', error.message, '| stack:', error.stack);
    res.status(500).json({ error: error.message || 'Failed to request training' });
  }
}

export async function getTrainings(req, res) {
  try {
    const userId = req.user.userId;
    const trainings = await prisma.trainingRecord.findMany({
      where: { userId },
      orderBy: { requestedAt: 'desc' }
    });
    res.json({ trainings });
  } catch (error) {
    console.error('getTrainings error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch requested trainings' });
  }
}

export async function getMeetings(req, res) {
  try {
    const userId = req.user.userId;
    const targetIds = [userId];
    if (req.user.role === 'DEVELOPER') {
      const mockEmployee = await prisma.user.findUnique({ where: { email: 'mock.employee@dev.local' } });
      if (mockEmployee) {
        targetIds.push(mockEmployee.id);
      }
    }

    const meetings = await prisma.meeting.findMany({
      where: { employeeId: { in: targetIds } },
      orderBy: { scheduledAt: 'desc' },
      include: {
        organizer: { select: { fullName: true, email: true } }
      }
    });
    res.json({ meetings });
  } catch (error) {
    console.error('getMeetings error:', error);
    res.status(500).json({ error: 'Failed to fetch scheduled meetings' });
  }
}

export async function updateMeetingNotes(req, res) {
  try {
    const userId = req.user.userId;
    const { id } = req.params;
    const { notes } = req.body;

    const meeting = await prisma.meeting.findUnique({
      where: { id }
    });

    if (!meeting) {
      return res.status(404).json({ error: 'Meeting not found' });
    }

    const isParticipant = meeting.employeeId === userId || meeting.organizerId === userId;
    const isDeveloper = req.user.role === 'DEVELOPER';

    if (!isParticipant && !isDeveloper) {
      return res.status(403).json({ error: 'Forbidden: You are not a participant in this meeting' });
    }

    const updated = await prisma.meeting.update({
      where: { id },
      data: { notes }
    });

    res.json({ meeting: updated });
  } catch (error) {
    console.error('updateMeetingNotes error:', error);
    res.status(500).json({ error: 'Failed to update meeting notes' });
  }
}

export async function getPeerPartner(req, res) {
  try {
    const userId = req.user.userId;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        peerPartner: {
          select: {
            id: true,
            fullName: true,
            email: true,
            division: true
          }
        }
      }
    });
    res.json({ peerPartner: user?.peerPartner || null });
  } catch (error) {
    console.error('getPeerPartner error:', error);
    res.status(500).json({ error: 'Failed to fetch peer partner details' });
  }
}

export async function qaReset(req, res) {
  try {
    const userId = req.user.userId;
    
    // Clear all onboarding related data
    await prisma.$transaction([
      prisma.requirementSubmission.deleteMany({ where: { userId } }),
      prisma.meeting.deleteMany({ where: { employeeId: userId } }),
      prisma.journalEntry.deleteMany({ where: { userId } }),
      prisma.quizSubmission.deleteMany({ where: { userId } }),
      prisma.trainingRecord.deleteMany({ where: { userId } }),
      prisma.milestone.deleteMany({ where: { userId } }),
      prisma.userModuleProgress.deleteMany({ where: { userId } })
    ]);

    const firstPhase = await prisma.phase.findFirst({
      where: { isArchived: false },
      orderBy: { order: 'asc' }
    });

    if (firstPhase) {
      await prisma.onboardingRecord.upsert({
        where: { userId },
        update: { phaseId: firstPhase.id, completedAt: null },
        create: { userId, phaseId: firstPhase.id, startDate: new Date() }
      });
    }

    res.json({ success: true, message: 'Onboarding progress successfully reset' });
  } catch (error) {
    console.error('qaReset error:', error);
    res.status(500).json({ error: 'Failed to reset progress' });
  }
}

export async function qaCompletePhase(req, res) {
  try {
    const userId = req.user.userId;
    const { phaseName } = req.body;

    const user = await prisma.user.findUnique({
      where: { id: userId }
    });

    // Fallback supervisor to admin if none assigned
    let supervisorId = user.supervisorId;
    if (!supervisorId) {
      const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
      supervisorId = admin?.id || userId;
    }

    if (phaseName === 'PREPARATION') {
      await prisma.requirementSubmission.upsert({
        where: { requirementId_userId: { requirementId: 'PRE_EMPLOYMENT_DOCS', userId } },
        update: { status: 'APPROVED', reviewedAt: new Date() },
        create: { requirementId: 'PRE_EMPLOYMENT_DOCS', userId, status: 'APPROVED', submittedAt: new Date(), reviewedAt: new Date() }
      });
    } else if (phaseName === 'INTRODUCTION') {
      await prisma.meeting.create({
        data: {
          employeeId: userId,
          organizerId: supervisorId,
          meetingType: 'ORIENTATION',
          scheduledAt: new Date(),
          completedAt: new Date()
        }
      });
    } else if (phaseName === 'FIRST_MONTH') {
      await prisma.meeting.create({
        data: {
          employeeId: userId,
          organizerId: supervisorId,
          meetingType: 'TARGET_SETTING',
          scheduledAt: new Date(),
          completedAt: new Date()
        }
      });
    } else if (phaseName === 'DISCOVERY') {
      await prisma.meeting.create({
        data: {
          employeeId: userId,
          organizerId: supervisorId,
          meetingType: 'COACHING_3MO',
          scheduledAt: new Date(),
          completedAt: new Date()
        }
      });
      await prisma.meeting.create({
        data: {
          employeeId: userId,
          organizerId: supervisorId,
          meetingType: 'COACHING_6MO',
          scheduledAt: new Date(),
          completedAt: new Date()
        }
      });
      
      const phase = await prisma.phase.findFirst({ where: { name: 'DISCOVERY' } });
      await prisma.journalEntry.create({
        data: {
          userId,
          content: 'QA Automated reflective log entry.',
          phaseId: phase?.id || ''
        }
      });
    } else if (phaseName === 'ENGAGEMENT') {
      await prisma.meeting.create({
        data: {
          employeeId: userId,
          organizerId: supervisorId,
          meetingType: 'COACHING_1YR',
          scheduledAt: new Date(),
          completedAt: new Date()
        }
      });
    }

    // Trigger phase advancement evaluation
    await checkAndAdvancePhase(userId);

    res.json({ success: true, message: `Successfully completed criteria for phase: ${phaseName}` });
  } catch (error) {
    console.error('qaCompletePhase error:', error);
    res.status(500).json({ error: 'Failed to complete phase criteria' });
  }
}

export async function getHomepageConfig(req, res) {
  try {
    let config = await prisma.homepageConfig.findFirst();
    if (!config) {
      config = await prisma.homepageConfig.create({
        data: {
          welcomeVideoUrl: '',
          tourVideoUrl: '',
          historyVideoUrl: '',
          hrisLink: ''
        }
      });
    }
    res.json({ config });
  } catch (error) {
    console.error('employee getHomepageConfig error:', error);
    res.status(500).json({ error: 'Failed to retrieve homepage config' });
  }
}

export async function qaCompleteModule(req, res) {
  try {
    const userId = req.user.userId;
    const allModules = await prisma.onboardingModule.findMany({
      where: { isArchived: false },
      orderBy: { order: 'asc' }
    });
    const completedProgress = await prisma.userModuleProgress.findMany({
      where: { userId, status: 'COMPLETED' }
    });
    const completedIds = completedProgress.map(p => p.moduleId);
    const nextModule = allModules.find(m => !completedIds.includes(m.id));

    if (nextModule) {
      await prisma.userModuleProgress.upsert({
        where: { userId_moduleId: { userId, moduleId: nextModule.id } },
        update: { status: 'COMPLETED', completedAt: new Date() },
        create: { userId, moduleId: nextModule.id, status: 'COMPLETED', startedAt: new Date(), completedAt: new Date() }
      });
      res.json({ success: true, message: `Completed module: ${nextModule.title}` });
    } else {
      res.json({ success: true, message: 'All modules are already completed!' });
    }
  } catch (error) {
    console.error('qaCompleteModule error:', error);
    res.status(500).json({ error: 'Failed to complete module' });
  }
}

export async function qaRejectRequirement(req, res) {
  try {
    const userId = req.user.userId;
    let firstReq = await prisma.requirement.findFirst({
      where: { isArchived: false },
      orderBy: { order: 'asc' }
    });

    if (!firstReq) {
      const firstPhase = await prisma.phase.findFirst({
        where: { isArchived: false },
        orderBy: { order: 'asc' }
      });
      const firstModule = await prisma.onboardingModule.findFirst({
        where: { isArchived: false },
        orderBy: { order: 'asc' }
      });
      if (firstPhase) {
        firstReq = await prisma.requirement.create({
          data: {
            id: 'PRE_EMPLOYMENT_DOCS',
            title: 'Pre-employment Documents',
            type: 'DOCUMENT_UPLOAD',
            phaseId: firstPhase.id,
            moduleId: firstModule ? firstModule.id : null,
            order: 1
          }
        });
      }
    } else if (firstReq && !firstReq.moduleId) {
      const firstModule = await prisma.onboardingModule.findFirst({
        where: { isArchived: false },
        orderBy: { order: 'asc' }
      });
      if (firstModule) {
        firstReq = await prisma.requirement.update({
          where: { id: firstReq.id },
          data: { moduleId: firstModule.id }
        });
      }
    }

    if (firstReq) {
      await prisma.requirementSubmission.upsert({
        where: { requirementId_userId: { requirementId: firstReq.id, userId } },
        update: { status: 'REJECTED_NEEDS_REVISION', feedback: 'QA Testing: Please revise this document.', reviewedAt: new Date() },
        create: { requirementId: firstReq.id, userId, status: 'REJECTED_NEEDS_REVISION', feedback: 'QA Testing: Please revise this document.', submittedAt: new Date(), reviewedAt: new Date() }
      });
      res.json({ success: true, message: `Rejected requirement: ${firstReq.title}` });
    } else {
      res.status(400).json({ error: 'No requirement found to reject.' });
    }
  } catch (error) {
    console.error('qaRejectRequirement error:', error);
    res.status(500).json({ error: 'Failed to reject requirement' });
  }
}

