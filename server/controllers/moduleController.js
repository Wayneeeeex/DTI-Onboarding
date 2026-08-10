import prisma from '../utils/db.js';
import { z } from 'zod';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';
import { checkAndAdvancePhase } from '../services/phaseAdvancement.js';

export async function getMyModules(req, res) {
  try {
    const userId = req.user.userId;

    const [allModules, userProgress, allRequirements, userSubmissions] = await Promise.all([
      prisma.onboardingModule.findMany({
        where: { isArchived: false },
        orderBy: { order: 'asc' }
      }),
      prisma.userModuleProgress.findMany({
        where: { userId }
      }),
      prisma.requirement.findMany({
        where: { isArchived: false }
      }),
      prisma.requirementSubmission.findMany({
        where: { userId }
      })
    ]);

    const progressMap = {};
    userProgress.forEach(p => {
      progressMap[p.moduleId] = p.status;
    });

    let previousCompleted = true; // The first module is always sequentially unlocked

    const modulesWithStatus = allModules.map(module => {
      const now = new Date();
      let finalStatus = progressMap[module.id] || 'NOT_STARTED';
      let lockedReason = null;

      // Check if any requirement belonging to this module is rejected
      const moduleReqs = allRequirements.filter(r => r.moduleId === module.id);
      const hasRejected = moduleReqs.some(r => {
        const sub = userSubmissions.find(s => s.requirementId === r.id);
        return sub && sub.status === 'REJECTED_NEEDS_REVISION';
      });

      if (hasRejected && finalStatus !== 'COMPLETED') {
        finalStatus = 'action-required';
      } else if (finalStatus !== 'COMPLETED') {
        if (module.openAt && now < new Date(module.openAt)) {
          finalStatus = 'LOCKED';
          lockedReason = 'SCHEDULED';
        } 
        else if (!previousCompleted) {
          finalStatus = 'LOCKED';
          lockedReason = 'PREVIOUS_INCOMPLETE';
        }
      }

      // Track sequential progress for the next module in the loop
      if (finalStatus !== 'COMPLETED') {
        previousCompleted = false;
      }

      return {
        id: module.id,
        title: module.title,
        description: module.description,
        type: module.type,
        content: module.content,
        order: module.order,
        openAt: module.openAt,
        status: finalStatus.toLowerCase().replace('_', '-'),
        progress: finalStatus === 'COMPLETED' ? 100 : 0,
        lockedReason
      };
    });

    res.json({ modules: modulesWithStatus });
  } catch (error) {
    console.error('getMyModules error:', error);
    res.status(500).json({ error: 'Failed to fetch modules' });
  }
}

const progressSchema = z.object({
  watchTimeSecs: z.number().int().nonnegative().optional(),
  status: z.enum(['IN_PROGRESS', 'COMPLETED']).optional()
});

export async function updateProgress(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    const parsed = progressSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid progress data', details: parsed.error });
    }

    const { watchTimeSecs, status } = parsed.data;

    const dataToUpdate = {};
    if (watchTimeSecs !== undefined) dataToUpdate.watchTimeSecs = watchTimeSecs;
    if (status !== undefined) dataToUpdate.status = status;
    if (status === 'COMPLETED') dataToUpdate.completedAt = new Date();

    const progress = await prisma.userModuleProgress.upsert({
      where: { userId_moduleId: { userId, moduleId: id } },
      update: dataToUpdate,
      create: {
        userId,
        moduleId: id,
        status: status || 'IN_PROGRESS',
        watchTimeSecs: watchTimeSecs || 0,
        startedAt: new Date(),
        ...(status === 'COMPLETED' ? { completedAt: new Date() } : {})
      }
    });

    if (status === 'COMPLETED') {
      const reqLink = await prisma.requirement.findFirst({
        where: { moduleId: id, type: 'MODULE_COMPLETION', isArchived: false }
      });
      if (reqLink) {
        await prisma.requirementSubmission.upsert({
          where: { requirementId_userId: { requirementId: reqLink.id, userId } },
          update: { status: 'APPROVED', reviewedAt: new Date(), feedback: 'Auto-approved upon module completion' },
          create: { requirementId: reqLink.id, userId, status: 'APPROVED', reviewedAt: new Date(), feedback: 'Auto-approved upon module completion' }
        });
      }
      await checkAndAdvancePhase(userId);
    }

    res.json({ progress });
  } catch (error) {
    console.error('updateProgress error:', error);
    res.status(500).json({ error: 'Failed to update progress' });
  }
}

const uploadUrlSchema = z.object({
  fileName: z.string().min(1),
  fileType: z.string().min(1)
});

export async function generateUploadUrl(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    if (!supabaseAdmin) {
      return res.status(500).json({ error: 'Supabase storage is not configured.' });
    }

    const parsed = uploadUrlSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid upload request', details: parsed.error });
    }

    const { fileName } = parsed.data;
    const filePath = `onboarding/${userId}/${id}/${Date.now()}_${fileName}`;

    // Issue a signed URL for uploading
    const { data, error } = await supabaseAdmin
      .storage
      .from('onboarding')
      .createSignedUploadUrl(filePath);

    if (error) {
      throw error;
    }

    res.json({ uploadUrl: data.signedUrl, path: filePath });
  } catch (error) {
    console.error('generateUploadUrl error:', error);
    res.status(500).json({ error: 'Failed to generate upload URL' });
  }
}

const submitSchema = z.object({
  filePath: z.string().min(1)
});

export async function submitModule(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    const parsed = submitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid submit data', details: parsed.error });
    }

    const { filePath } = parsed.data;

    // Ensure the file path starts with the user's secure boundary
    const expectedPrefix = `onboarding/${userId}/${id}/`;
    if (!filePath.startsWith(expectedPrefix)) {
      return res.status(403).json({ error: 'Forbidden file path scope' });
    }

    const progress = await prisma.userModuleProgress.upsert({
      where: { userId_moduleId: { userId, moduleId: id } },
      update: {
        status: 'COMPLETED',
        completedAt: new Date(),
        submissionData: { filePath }
      },
      create: {
        userId,
        moduleId: id,
        status: 'COMPLETED',
        startedAt: new Date(),
        completedAt: new Date(),
        submissionData: { filePath }
      }
    });

    const reqLink = await prisma.requirement.findFirst({
      where: { moduleId: id, type: 'MODULE_COMPLETION', isArchived: false }
    });
    if (reqLink) {
      await prisma.requirementSubmission.upsert({
        where: { requirementId_userId: { requirementId: reqLink.id, userId } },
        update: { status: 'APPROVED', reviewedAt: new Date(), feedback: 'Auto-approved upon module submission' },
        create: { requirementId: reqLink.id, userId, status: 'APPROVED', reviewedAt: new Date(), feedback: 'Auto-approved upon module submission' }
      });
    }
    await checkAndAdvancePhase(userId);

    res.json({ progress });
  } catch (error) {
    console.error('submitModule error:', error);
    res.status(500).json({ error: 'Failed to submit module' });
  }
}

export async function resetMyProgress(req, res) {
  try {
    const userId = req.user.userId;

    await prisma.userModuleProgress.deleteMany({
      where: { userId }
    });

    await prisma.requirementSubmission.deleteMany({
      where: { userId }
    });

    res.json({ message: 'Onboarding progress reset successfully' });
  } catch (error) {
    console.error('resetMyProgress error:', error);
    res.status(500).json({ error: 'Failed to reset progress' });
  }
}
