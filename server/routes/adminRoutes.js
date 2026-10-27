import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as adminController from '../controllers/adminController.js';
import userImportRoutes from './userImportRoutes.js';

const router = express.Router();

router.use(authenticate);
// DEVELOPER is included deliberately: the developer dashboard exposes admin
// pages (Phases, Modules, milestone "Mark done"), so gating on ADMIN alone
// 403'd buttons the UI still renders for that role.
router.use(requireRole('ADMIN', 'DEVELOPER'));

// Users & Roles
router.use('/user-imports', userImportRoutes);
router.post('/users', adminController.createUser);
router.get('/users', adminController.getUsers);
// Lightweight complete roster for assignment dropdowns (no paging: a select
// must contain every eligible person regardless of list position).
router.get('/users/roster', adminController.getUserRoster);
router.patch('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);
router.patch('/users/:id/supervisor', adminController.assignSupervisor);
router.post('/users/:id/peer-partner', adminController.assignPeerPartner);
router.post('/users/:userId/onboarding-kit', adminController.pushOnboardingKitFile);

// User deletion audit (who deleted what, when) + manual restore
router.get('/user-deletion-audits', adminController.getDeletedUsers);
router.post('/user-deletion-audits/:auditId/restore', adminController.restoreDeletedUser);
router.get('/supervisor-tracker', adminController.getSupervisorTracker);

// Training Records
router.get('/training-records', adminController.getTrainingRecords);
router.patch('/training-records/:id', adminController.markTrainingAttended);
router.patch('/training-records/:id/review', adminController.reviewTrainingRecord);

// Dynamic Meeting Types
router.get('/meeting-types', adminController.getMeetingTypes);
router.post('/meeting-types', adminController.createMeetingType);
router.delete('/meeting-types/:id', adminController.deleteMeetingType);

// Supervisor Learning Videos
router.get('/learning-videos', adminController.getSupervisorLearningVideos);
router.post('/learning-videos', adminController.createSupervisorLearningVideo);
router.delete('/learning-videos/:id', adminController.deleteSupervisorLearningVideo);

// Feedback Survey Responses & Export
router.get('/feedback-responses', adminController.getFeedbackResponses);
router.get('/feedback-responses/export', adminController.exportFeedbackResponsesCsv);

// Requirements & Submissions
router.post('/requirements', adminController.createRequirement);
router.get('/requirements', adminController.getRequirements);
router.get('/requirements/:userId', adminController.getEmployeeChecklist);
router.patch('/submissions/:id', adminController.reviewSubmission);

// Milestones
router.post('/milestones/:userId', adminController.setMilestone);

// Phases (Dynamic CRUD)
router.post('/phases', adminController.createPhase);
router.get('/phases', adminController.getPhases);
router.patch('/phases/:id', adminController.updatePhase);
router.delete('/phases/:id', adminController.archivePhase);
router.delete('/phases/:id/permanent', adminController.deletePhasePermanent);

// Phase Criteria
router.get('/phases/:id/criteria', adminController.getPhaseCriteria);
router.post('/phases/:id/criteria', adminController.createPhaseCriterion);
router.patch('/criteria/:id', adminController.updatePhaseCriterion);
router.delete('/criteria/:id', adminController.deletePhaseCriterion);
// Requirements
router.delete('/requirements/:id', adminController.deleteRequirement);

// Onboarding Modules
router.post('/modules', adminController.createModule);
router.get('/modules', adminController.getModules);
router.patch('/modules/:id', adminController.updateModule);
router.delete('/modules/:id', adminController.archiveModule);
router.delete('/modules/:id/permanent', adminController.deleteModulePermanent);
router.post('/modules/upload-url', adminController.generateModuleUploadUrl);
router.put('/modules/:id/quiz', adminController.upsertQuiz);
router.get('/modules/:id/quiz', adminController.getModuleQuiz);

// Dashboard
router.get('/dashboard/metrics', adminController.getMetrics);

// Homepage Config
router.get('/homepage-config', adminController.getHomepageConfig);
router.patch('/homepage-config', adminController.updateHomepageConfig);

export default router;
