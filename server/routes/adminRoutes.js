import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as adminController from '../controllers/adminController.js';

const router = express.Router();

router.use(authenticate);
router.use(requireRole('ADMIN'));

// Users & Roles
router.post('/users', adminController.createUser);
router.get('/users', adminController.getUsers);
router.patch('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);
router.patch('/users/:id/supervisor', adminController.assignSupervisor);
router.post('/users/:id/peer-partner', adminController.assignPeerPartner);
router.post('/users/:userId/onboarding-kit', adminController.pushOnboardingKitFile);

// Training Records
router.patch('/training-records/:id', adminController.markTrainingAttended);

// Requirements & Submissions
router.post('/requirements', adminController.createRequirement);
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
router.patch('/criteria/:id', adminController.updatePhaseCriterion);
router.delete('/criteria/:id', adminController.deletePhaseCriterion);
// Requirements
router.post('/requirements', adminController.createRequirement);
router.delete('/requirements/:id', adminController.deleteRequirement);

// Onboarding Modules
router.post('/modules', adminController.createModule);
router.get('/modules', adminController.getModules);
router.patch('/modules/:id', adminController.updateModule);
router.delete('/modules/:id', adminController.archiveModule);
router.delete('/modules/:id/permanent', adminController.deleteModulePermanent);
router.post('/modules/upload-url', adminController.generateModuleUploadUrl);
router.put('/modules/:id/quiz', adminController.upsertQuiz);

// Dashboard
router.get('/dashboard/metrics', adminController.getMetrics);

// Homepage Config
router.get('/homepage-config', adminController.getHomepageConfig);
router.patch('/homepage-config', adminController.updateHomepageConfig);

export default router;
