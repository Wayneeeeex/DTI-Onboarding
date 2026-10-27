import { query, queryOne, genId } from '../utils/db.js';
import { z } from 'zod';
import { supabaseAdmin } from '../utils/supabaseAdmin.js';
import { checkAndAdvancePhase } from '../services/phaseAdvancement.js';
import { ownsUpload } from '../services/fileAccess.js';

export async function getMyModules(req, res) {
  try {
    const userId = req.user.userId;

    const [allModules, userProgress, allRequirements, userSubmissions] = await Promise.all([
      query(`SELECT * FROM OnboardingModule WHERE isArchived = false ORDER BY \`order\` ASC`, []),
      query(`SELECT * FROM UserModuleProgress WHERE userId = ?`, [userId]),
      query(`SELECT * FROM Requirement WHERE isArchived = false`, []),
      query(`SELECT * FROM RequirementSubmission WHERE userId = ?`, [userId])
    ]);

    const progressMap = {};
    userProgress.forEach(p => {
      progressMap[p.moduleId] = p.status;
    });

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
        progress: finalStatus === 'COMPLETED' ? 100 : (finalStatus === 'IN_PROGRESS' ? 50 : 0),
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

    const mod = await queryOne(
      `SELECT * FROM OnboardingModule WHERE id = ? AND isArchived = false`,
      [id]
    );
    if (!mod) {
      return res.status(404).json({ error: 'Module not found' });
    }
    if (mod.type === 'QUIZ' && status === 'COMPLETED') {
      return res.status(403).json({ error: 'Pass the quiz to complete this module' });
    }
    const now = new Date();
    if (mod.openAt && now < new Date(mod.openAt)) {
      return res.status(403).json({ error: 'This module is scheduled to open at a later date' });
    }

    const existing = await queryOne(
      `SELECT * FROM UserModuleProgress WHERE userId = ? AND moduleId = ?`,
      [userId, id]
    );

    if (existing) {
      const updates = [];
      const vals = [];
      if (watchTimeSecs !== undefined) { updates.push('watchTimeSecs = ?'); vals.push(watchTimeSecs); }
      if (status !== undefined) { updates.push('status = ?'); vals.push(status); }
      if (status === 'COMPLETED') { updates.push('completedAt = NOW()'); }
      if (updates.length) {
        vals.push(userId, id);
        await query(`UPDATE UserModuleProgress SET ${updates.join(', ')} WHERE userId = ? AND moduleId = ?`, vals);
      }
    } else {
      const progId = genId();
      await query(
        `INSERT INTO UserModuleProgress (id, userId, moduleId, status, watchTimeSecs, startedAt, completedAt)
         VALUES (?, ?, ?, ?, ?, NOW(), ?)`,
        [progId, userId, id, status || 'IN_PROGRESS', watchTimeSecs || 0, status === 'COMPLETED' ? new Date() : null]
      );
    }

    if (status === 'COMPLETED') {
      const reqLink = await queryOne(
        `SELECT * FROM Requirement WHERE moduleId = ? AND type = 'MODULE_COMPLETION' AND isArchived = false LIMIT 1`,
        [id]
      );
      if (reqLink) {
        const ex = await queryOne(
          `SELECT id FROM RequirementSubmission WHERE requirementId = ? AND userId = ?`,
          [reqLink.id, userId]
        );
        if (ex) {
          await query(
            `UPDATE RequirementSubmission SET status = 'APPROVED', reviewedAt = NOW(), feedback = 'Auto-approved upon module completion' WHERE id = ?`,
            [ex.id]
          );
        } else {
          const subId = genId();
          await query(
            `INSERT INTO RequirementSubmission (id, requirementId, userId, status, reviewedAt, feedback)
             VALUES (?, ?, ?, 'APPROVED', NOW(), 'Auto-approved upon module completion')`,
            [subId, reqLink.id, userId]
          );
        }
      }
      await checkAndAdvancePhase(userId);
    }

    const progress = await queryOne(
      `SELECT * FROM UserModuleProgress WHERE userId = ? AND moduleId = ?`,
      [userId, id]
    );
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
    const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `onboarding/${userId}/${id}/${Date.now()}_${safeFileName}`;

    const { data, error } = await supabaseAdmin
      .storage
      .from('onboarding')
      .createSignedUploadUrl(filePath);

    if (error) throw error;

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
    if (!ownsUpload(filePath, userId, id)) {
      return res.status(403).json({ error: 'The file must belong to your module upload' });
    }
    const mod = await queryOne(`SELECT * FROM OnboardingModule WHERE id=? AND isArchived=false`, [id]);
    if (!mod) return res.status(404).json({ error: 'Module not found' });
    if (mod.type !== 'FILE_UPLOAD') {
      return res.status(403).json({ error: 'This module does not accept file submissions' });
    }
    if (mod.openAt && new Date() < new Date(mod.openAt)) {
      return res.status(403).json({ error: 'This module is not open yet' });
    }

    const existing = await queryOne(
      `SELECT id FROM UserModuleProgress WHERE userId = ? AND moduleId = ?`,
      [userId, id]
    );

    if (existing) {
      await query(
        `UPDATE UserModuleProgress SET status = 'COMPLETED', completedAt = NOW(), submissionData = ? WHERE id = ?`,
        [JSON.stringify({ filePath }), existing.id]
      );
    } else {
      const progId = genId();
      await query(
        `INSERT INTO UserModuleProgress (id, userId, moduleId, status, startedAt, completedAt, submissionData)
         VALUES (?, ?, ?, 'COMPLETED', NOW(), NOW(), ?)`,
        [progId, userId, id, JSON.stringify({ filePath })]
      );
    }

    const reqLink = await queryOne(
      `SELECT * FROM Requirement WHERE moduleId = ? AND type = 'MODULE_COMPLETION' AND isArchived = false LIMIT 1`,
      [id]
    );
    if (reqLink) {
      const ex = await queryOne(
        `SELECT id FROM RequirementSubmission WHERE requirementId = ? AND userId = ?`,
        [reqLink.id, userId]
      );
      if (ex) {
        await query(
          `UPDATE RequirementSubmission SET status = 'APPROVED', reviewedAt = NOW(), feedback = 'Auto-approved upon module submission' WHERE id = ?`,
          [ex.id]
        );
      } else {
        const subId = genId();
        await query(
          `INSERT INTO RequirementSubmission (id, requirementId, userId, status, reviewedAt, feedback)
           VALUES (?, ?, ?, 'APPROVED', NOW(), 'Auto-approved upon module submission')`,
          [subId, reqLink.id, userId]
        );
      }
    }
    await checkAndAdvancePhase(userId);

    const progress = await queryOne(
      `SELECT * FROM UserModuleProgress WHERE userId = ? AND moduleId = ?`,
      [userId, id]
    );
    res.json({ progress });
  } catch (error) {
    console.error('submitModule error:', error);
    res.status(500).json({ error: 'Failed to submit module' });
  }
}

export async function resetMyProgress(req, res) {
  try {
    const userId = req.user.userId;
    await query(`DELETE FROM UserModuleProgress WHERE userId = ?`, [userId]);
    await query(`DELETE FROM RequirementSubmission WHERE userId = ?`, [userId]);
    res.json({ message: 'Onboarding progress reset successfully' });
  } catch (error) {
    console.error('resetMyProgress error:', error);
    res.status(500).json({ error: 'Failed to reset progress' });
  }
}
