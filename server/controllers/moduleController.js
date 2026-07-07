import prisma from '../utils/db.js';

export async function getMyModules(req, res) {
  try {
    const userId = req.user.userId;

    const allModules = await prisma.onboardingModule.findMany({
      where: { isArchived: false },
      orderBy: { order: 'asc' }
    });

    const userProgress = await prisma.userModuleProgress.findMany({
      where: { userId }
    });

    const progressMap = {};
    userProgress.forEach(p => {
      progressMap[p.moduleId] = p.status;
    });

    let previousCompleted = true; // The first module is always sequentially unlocked

    const modulesWithStatus = allModules.map(module => {
      const now = new Date();
      let finalStatus = progressMap[module.id] || 'NOT_STARTED';
      let lockedReason = null;

      // 1. Time-based locking
      if (module.openAt && now < new Date(module.openAt)) {
        finalStatus = 'LOCKED';
        lockedReason = 'SCHEDULED';
      } 
      // 2. Sequential locking
      else if (!previousCompleted) {
        finalStatus = 'LOCKED';
        lockedReason = 'PREVIOUS_INCOMPLETE';
      }

      // Track sequential progress for the next module in the loop
      if (finalStatus !== 'COMPLETED') {
        previousCompleted = false;
      }

      return {
        id: module.id,
        title: module.title,
        description: module.description,
        order: module.order,
        openAt: module.openAt,
        status: finalStatus,
        lockedReason
      };
    });

    res.json({ modules: modulesWithStatus });
  } catch (error) {
    console.error('getMyModules error:', error);
    res.status(500).json({ error: 'Failed to fetch modules' });
  }
}

export async function startModule(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    // Check if progress already exists
    const existing = await prisma.userModuleProgress.findUnique({
      where: { userId_moduleId: { userId, moduleId: id } }
    });

    if (existing) {
      return res.status(400).json({ error: 'Module already started or completed' });
    }

    const progress = await prisma.userModuleProgress.create({
      data: {
        userId,
        moduleId: id,
        status: 'IN_PROGRESS',
        startedAt: new Date()
      }
    });

    res.json({ progress });
  } catch (error) {
    console.error('startModule error:', error);
    res.status(500).json({ error: 'Failed to start module' });
  }
}

export async function completeModule(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user.userId;

    const progress = await prisma.userModuleProgress.update({
      where: { userId_moduleId: { userId, moduleId: id } },
      data: {
        status: 'COMPLETED',
        completedAt: new Date()
      }
    });

    res.json({ progress });
  } catch (error) {
    console.error('completeModule error:', error);
    res.status(500).json({ error: 'Failed to complete module' });
  }
}
