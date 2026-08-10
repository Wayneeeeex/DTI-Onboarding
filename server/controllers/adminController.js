import prisma from '../utils/db.js';
import bcrypt from 'bcryptjs';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';
import { checkAndAdvancePhase } from '../services/phaseAdvancement.js';

// =============================================================================
// Users & Roles
// =============================================================================

export async function createUser(req, res) {
  try {
    const { fullName, email, employeeId, password, role, supervisorId, division } = req.body;

    const userExist = await prisma.user.findUnique({
      where: { employeeId: employeeId }
    })

    if (userExist) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        fullName,
        email,
        employeeId,
        passwordHash,
        role: role || 'EMPLOYEE',
        mustChangePassword: true,
        supervisorId: supervisorId || null,
        division: division || null
      },
      select: { id: true, fullName: true, email: true, role: true }
    });

    // Auto-create onboarding record for employees
    if (user.role === 'EMPLOYEE') {
      await prisma.onboardingRecord.create({
        data: { userId: user.id, startDate: new Date() }
      });
    }

    res.status(201).json({ user });
  } catch (error) {
    console.error('createUser error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
}

export async function getMetrics(req, res) {
  try {
    const [totalEmployees, totalSupervisors, totalModules, employeesWithRecord, completedEmployees, pendingTrainings] = await Promise.all([
      prisma.user.count({ where: { role: 'EMPLOYEE' } }),
      prisma.user.count({ where: { role: 'SUPERVISOR' } }),
      prisma.onboardingModule.count({ where: { isArchived: false } }),
      prisma.onboardingRecord.count({ where: { isArchived: false } }),
      // TEMPORARY completion proxy — replace once Phase/PhaseCriterion progress
      // calculation is built. completedAt being non-null just means the record
      // was marked done, not that criteria were actually satisfied.
      prisma.onboardingRecord.count({ where: { isArchived: false, completedAt: { not: null } } }),
      // "Pending" not "overdue" — TrainingRecord has no due date field to compare
      // against yet. If a due date is added later, this can become a true overdue count.
      prisma.trainingRecord.count({ where: { status: { not: 'ATTENDED' } } })
    ]);

    const avgCompletion = employeesWithRecord > 0
      ? Math.round((completedEmployees / employeesWithRecord) * 100)
      : 0;

    res.json({
      metrics: {
        totalEmployees,
        totalSupervisors,
        totalModules,
        avgCompletion, // TEMPORARY — see note above
        pendingTrainings
      }
    });
  } catch (error) {
    console.error('getMetrics error:', error);
    res.status(500).json({ error: 'Failed to fetch metrics' });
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
        division: true,
        supervisor: { select: { id: true, fullName: true } },
        peerPartner: { select: { id: true, fullName: true } },
        onboardingRecord: { select: { id: true, phaseId: true, startDate: true, completedAt: true } }
      }
    });
    res.json({ users });
  } catch (error) {
    console.error('getUsers error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
}

export async function assignSupervisor(req, res) {
  try {
    const { id } = req.params;
    const { supervisorId } = req.body;
    const user = await prisma.user.update({
      where: { id },
      data: { supervisorId },
      select: { id: true, fullName: true, supervisor: { select: { fullName: true } } }
    });
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to assign supervisor' });
  }
}

export async function assignPeerPartner(req, res) {
  try {
    const { id } = req.params;
    const { peerPartnerId } = req.body;
    const user = await prisma.user.update({
      where: { id },
      data: { peerPartnerId },
      select: { id: true, fullName: true, peerPartner: { select: { fullName: true } } }
    });
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to assign peer partner' });
  }
}

export async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { fullName, email, employeeId, division, role, password } = req.body;

    const existingUser = await prisma.user.findUnique({ where: { id } });
    if (!existingUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (email && email !== existingUser.email) {
      const emailExists = await prisma.user.findUnique({ where: { email } });
      if (emailExists) {
        return res.status(400).json({ error: 'Email already in use by another user' });
      }
    }

    if (employeeId && employeeId !== existingUser.employeeId) {
      const empIdExists = await prisma.user.findUnique({ where: { employeeId } });
      if (empIdExists) {
        return res.status(400).json({ error: 'Employee ID already in use by another user' });
      }
    }

    const dataToUpdate = {};
    if (fullName !== undefined) dataToUpdate.fullName = fullName.trim();
    if (email !== undefined) dataToUpdate.email = email.trim();
    if (employeeId !== undefined) dataToUpdate.employeeId = employeeId.trim();
    if (division !== undefined) dataToUpdate.division = division ? division.trim() : null;
    if (role !== undefined) dataToUpdate.role = role;
    if (password && password.trim() !== '') {
      dataToUpdate.passwordHash = await bcrypt.hash(password, 10);
      dataToUpdate.mustChangePassword = true;
    }

    const user = await prisma.user.update({
      where: { id },
      data: dataToUpdate,
      select: {
        id: true,
        fullName: true,
        email: true,
        employeeId: true,
        role: true,
        division: true,
        supervisor: { select: { id: true, fullName: true } },
        peerPartner: { select: { id: true, fullName: true } }
      }
    });

    if (user.role === 'EMPLOYEE') {
      const record = await prisma.onboardingRecord.findUnique({ where: { userId: id } });
      if (!record) {
        await prisma.onboardingRecord.create({
          data: { userId: id, startDate: new Date() }
        });
      }
    }

    res.json({ user });
  } catch (error) {
    console.error('updateUser error:', error);
    res.status(500).json({ error: 'Failed to update user' });
  }
}

export async function deleteUser(req, res) {
  try {
    const { id } = req.params;

    if (req.user && req.user.id === id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    await prisma.$transaction([
      prisma.onboardingRecord.deleteMany({ where: { userId: id } }),
      prisma.requirementSubmission.deleteMany({ where: { userId: id } }),
      prisma.milestone.deleteMany({ where: { userId: id } }),
      prisma.meeting.deleteMany({ where: { OR: [{ employeeId: id }, { organizerId: id }] } }),
      prisma.journalEntry.deleteMany({ where: { userId: id } }),
      prisma.quizSubmission.deleteMany({ where: { userId: id } }),
      prisma.trainingRecord.deleteMany({ where: { userId: id } }),
      prisma.onboardingKitFile.deleteMany({ where: { userId: id } }),
      prisma.employeeProfile.deleteMany({ where: { userId: id } }),
      prisma.userSettings.deleteMany({ where: { userId: id } }),
      prisma.userModuleProgress.deleteMany({ where: { userId: id } }),
      prisma.user.delete({ where: { id } })
    ]);

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('deleteUser error:', error);
    res.status(500).json({ error: 'Failed to delete user' });
  }
}


// =============================================================================
// Onboarding Modules (Admin CRUD)
// =============================================================================

export async function createModule(req, res) {
  try {
    const { title, description, type, content, order, openAt } = req.body;
    const module = await prisma.onboardingModule.create({
      data: {
        title,
        description: description || null,
        type: type || 'TEXT_CONTENT',
        content: content || null,
        order,
        openAt: openAt ? new Date(openAt) : null
      }
    });
    res.status(201).json({ module });
  } catch (error) {
    console.error('createModule error:', error);
    res.status(500).json({ error: 'Failed to create module' });
  }
}

export async function getModules(req, res) {
  try {
    const isArchivedQuery = req.query.archived === 'true';
    const modules = await prisma.onboardingModule.findMany({
      where: { isArchived: isArchivedQuery },
      orderBy: { order: 'asc' },
      include: { requirements: { select: { id: true, phaseId: true, phase: { select: { name: true } } } } }
    });
    res.json({ modules });
  } catch (error) {
    console.error('getModules error:', error);
    res.status(500).json({ error: 'Failed to fetch modules' });
  }
}

export async function updateModule(req, res) {
  try {
    const { id } = req.params;
    const { title, description, type, content, order, openAt, isArchived } = req.body;
    const module = await prisma.onboardingModule.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(type !== undefined && { type }),
        ...(content !== undefined && { content }),
        ...(order !== undefined && { order }),
        ...(openAt !== undefined && { openAt: openAt ? new Date(openAt) : null }),
        ...(isArchived !== undefined && { isArchived })
      }
    });
    res.json({ module });
  } catch (error) {
    console.error('updateModule error:', error);
    res.status(500).json({ error: 'Failed to update module' });
  }
}

export async function archiveModule(req, res) {
  try {
    const { id } = req.params;
    // Soft-delete only — preserves referential integrity for UserModuleProgress history
    const module = await prisma.onboardingModule.update({
      where: { id },
      data: { isArchived: true }
    });
    res.json({ message: 'Module archived successfully', module });
  } catch (error) {
    console.error('archiveModule error:', error);
    res.status(500).json({ error: 'Failed to archive module' });
  }
}

export async function deleteModulePermanent(req, res) {
  try {
    const { id } = req.params;
    await prisma.$transaction([
      prisma.userModuleProgress.deleteMany({ where: { moduleId: id } }),
      prisma.requirement.deleteMany({ where: { moduleId: id } }),
      prisma.onboardingModule.delete({ where: { id } })
    ]);
    res.json({ message: 'Module permanently deleted successfully' });
  } catch (error) {
    console.error('deleteModulePermanent error:', error);
    res.status(500).json({ error: 'Failed to delete module permanently' });
  }
}

export async function generateModuleUploadUrl(req, res) {
  try {
    const { fileName } = req.body;
    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required' });
    }

    const cleanFileName = fileName.replace(/[^a-zA-Z0-9.\-_]/g, '_');
    const filePath = `admin-modules/${Date.now()}_${cleanFileName}`;

    if (supabaseAdmin) {
      try {
        let { data, error } = await supabaseAdmin
          .storage
          .from('onboarding')
          .createSignedUploadUrl(filePath);

        if (error) {
          console.warn('Initial Supabase signed upload error, attempting auto-create bucket:', error.message);
          await supabaseAdmin.storage.createBucket('onboarding', { public: true }).catch(err => {
            console.warn('Could not auto-create bucket:', err.message);
          });
          const retry = await supabaseAdmin.storage.from('onboarding').createSignedUploadUrl(filePath);
          data = retry.data;
          error = retry.error;
        }

        if (!error && data?.signedUrl) {
          const publicUrlData = supabaseAdmin.storage.from('onboarding').getPublicUrl(filePath);
          return res.json({
            uploadUrl: data.signedUrl,
            path: filePath,
            fileUrl: publicUrlData.data?.publicUrl || null
          });
        }
      } catch (sbError) {
        console.warn('Supabase storage error in generateModuleUploadUrl:', sbError.message);
      }
    }

    res.json({
      uploadUrl: null,
      path: filePath,
      fileUrl: null
    });
  } catch (error) {
    console.error('generateModuleUploadUrl error:', error);
    res.status(500).json({ error: 'Failed to generate module upload URL' });
  }
}

// =============================================================================
// Onboarding Kit (Admin → Employee file push)
// =============================================================================

export async function pushOnboardingKitFile(req, res) {
  try {
    const { userId } = req.params;
    const { title, fileUrl } = req.body;

    const kitFile = await prisma.onboardingKitFile.create({
      data: { userId, title, fileUrl }
    });
    res.status(201).json({ kitFile });
  } catch (error) {
    console.error('pushOnboardingKitFile error:', error);
    res.status(500).json({ error: 'Failed to push onboarding kit file' });
  }
}

// =============================================================================
// Training Records
// =============================================================================

export async function markTrainingAttended(req, res) {
  try {
    const { id } = req.params;

    const record = await prisma.trainingRecord.update({
      where: { id },
      data: { status: 'ATTENDED', attendedAt: new Date() }
    });
    res.json({ record });
  } catch (error) {
    console.error('markTrainingAttended error:', error);
    res.status(500).json({ error: 'Failed to mark training as attended' });
  }
}

// =============================================================================
// Phases (Dynamic CRUD)
// =============================================================================

export async function createPhase(req, res) {
  try {
    const { name, description, order } = req.body;
    const phase = await prisma.phase.create({
      data: { name, description, order }
    });
    res.status(201).json({ phase });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create phase' });
  }
}

export async function getPhases(req, res) {
  try {
    const phases = await prisma.phase.findMany({
      where: { isArchived: false },
      orderBy: { order: 'asc' },
      include: { criteria: true }
    });
    res.json({ phases });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch phases' });
  }
}

export async function updatePhase(req, res) {
  try {
    const { id } = req.params;
    const { name, description, order } = req.body;
    const phase = await prisma.phase.update({
      where: { id },
      data: { name, description, order }
    });
    res.json({ phase });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update phase' });
  }
}

export async function archivePhase(req, res) {
  try {
    const { id } = req.params;
    // Soft-delete only — preserves referential integrity for historical records
    const phase = await prisma.phase.update({
      where: { id },
      data: { isArchived: true }
    });
    res.json({ message: 'Phase archived successfully', phase });
  } catch (error) {
    res.status(500).json({ error: 'Failed to archive phase' });
  }
}

// =============================================================================
// Phase Criteria (Rules Engine CRUD)
// =============================================================================

export async function getPhaseCriteria(req, res) {
  try {
    const { id } = req.params;
    const criteria = await prisma.phaseCriterion.findMany({
      where: { phaseId: id }
    });
    res.json({ criteria });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch phase criteria' });
  }
}

export async function createPhaseCriterion(req, res) {
  try {
    const { id } = req.params;
    const { type, targetRef, minCount } = req.body;
    const criterion = await prisma.phaseCriterion.create({
      data: { phaseId: id, type, targetRef, minCount }
    });
    res.status(201).json({ criterion });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create criterion' });
  }
}

export async function updatePhaseCriterion(req, res) {
  try {
    const { id } = req.params;
    const { type, targetRef, minCount } = req.body;
    const criterion = await prisma.phaseCriterion.update({
      where: { id },
      data: { type, targetRef, minCount }
    });
    res.json({ criterion });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update criterion' });
  }
}

export async function deletePhaseCriterion(req, res) {
  try {
    const { id } = req.params;
    await prisma.phaseCriterion.delete({ where: { id } });
    res.json({ message: 'Criterion deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete criterion' });
  }
}

export async function createRequirement(req, res) { res.status(501).json({ error: 'Not implemented' }); }

export async function getEmployeeChecklist(req, res) {
  try {
    const { userId } = req.params;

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
          orderBy: { order: 'asc' }
        },
        criteria: true
      }
    });

    const [submissions, milestones, meetings, journalCount] = await Promise.all([
      prisma.requirementSubmission.findMany({ where: { userId } }),
      prisma.milestone.findMany({ where: { userId } }),
      prisma.meeting.findMany({ where: { employeeId: userId } }),
      prisma.journalEntry.count({ where: { userId } })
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
        completedCrits,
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
    console.error('getEmployeeChecklist error:', error);
    res.status(500).json({ error: 'Failed to fetch employee checklist' });
  }
}

export async function reviewSubmission(req, res) {
  try {
    const { id } = req.params;
    const { status, feedback } = req.body;

    if (!status || !['APPROVED', 'REJECTED_NEEDS_REVISION'].includes(status)) {
      return res.status(400).json({ error: 'Valid status (APPROVED or REJECTED_NEEDS_REVISION) is required' });
    }

    const submission = await prisma.requirementSubmission.update({
      where: { id },
      data: {
        status,
        feedback,
        reviewedAt: new Date()
      }
    });

    // Automatically trigger phase evaluation on approval / review completion
    await checkAndAdvancePhase(submission.userId);

    res.json({ submission });
  } catch (error) {
    console.error('reviewSubmission error:', error);
    res.status(500).json({ error: 'Failed to review requirement submission' });
  }
}

// =============================================================================
// Stubs — Not yet implemented
// =============================================================================

export async function setMilestone(req, res) { res.status(501).json({ error: 'Not implemented' }); }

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
    console.error('getHomepageConfig error:', error);
    res.status(500).json({ error: 'Failed to retrieve homepage config' });
  }
}

export async function updateHomepageConfig(req, res) {
  try {
    const { welcomeVideoUrl, tourVideoUrl, historyVideoUrl, hrisLink } = req.body;
    let config = await prisma.homepageConfig.findFirst();
    if (!config) {
      config = await prisma.homepageConfig.create({
        data: {
          welcomeVideoUrl: welcomeVideoUrl || '',
          tourVideoUrl: tourVideoUrl || '',
          historyVideoUrl: historyVideoUrl || '',
          hrisLink: hrisLink || ''
        }
      });
    } else {
      config = await prisma.homepageConfig.update({
        where: { id: config.id },
        data: {
          welcomeVideoUrl: welcomeVideoUrl !== undefined ? welcomeVideoUrl : config.welcomeVideoUrl,
          tourVideoUrl: tourVideoUrl !== undefined ? tourVideoUrl : config.tourVideoUrl,
          historyVideoUrl: historyVideoUrl !== undefined ? historyVideoUrl : config.historyVideoUrl,
          hrisLink: hrisLink !== undefined ? hrisLink : config.hrisLink
        }
      });
    }
    res.json({ config });
  } catch (error) {
    console.error('updateHomepageConfig error:', error);
    res.status(500).json({ error: 'Failed to update homepage config' });
  }
}

export async function upsertQuiz(req, res) {
  try {
    const { id } = req.params;
    const { title, questions } = req.body;

    const quiz = await prisma.quiz.upsert({
      where: { id },
      update: { title, questions },
      create: { id, title, questions }
    });

    res.json({ quiz });
  } catch (error) {
    console.error('upsertQuiz error:', error);
    res.status(500).json({ error: 'Failed to save quiz details' });
  }
}

