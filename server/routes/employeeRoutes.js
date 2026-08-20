import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';

const router = express.Router();
router.use(authenticate);
router.use(requireRole('EMPLOYEE', 'DEVELOPER', 'ADMIN', 'SUPERVISOR', 'PEER_PARTNER'));

import * as employeeController from '../controllers/employeeController.js';

router.get('/onboarding-kit', employeeController.getOnboardingKit);
router.get('/checklist-pdf', employeeController.getChecklistPdf);
router.get('/certificate', employeeController.getCertificatePdf);

router.get('/checklist', employeeController.getChecklist);
router.post('/requirements/:id/upload-url', employeeController.generateRequirementUploadUrl);
router.post('/requirements/:id/upload', employeeController.uploadRequirementFile);
router.post('/requirements/:id/submit', employeeController.submitRequirement);
router.get('/peer-partner', employeeController.getPeerPartner);
router.get('/meetings', employeeController.getMeetings);
router.post('/journal', employeeController.submitJournal);
router.get('/journal', employeeController.getJournals);
router.get('/quiz/:id', employeeController.getQuiz);
router.post('/quiz/:id/submit', employeeController.submitQuiz);
router.post('/trainings', employeeController.requestTraining);
router.get('/trainings', employeeController.getTrainings);
router.post('/qa/reset', employeeController.qaReset);
router.post('/qa/complete-phase', employeeController.qaCompletePhase);
router.get('/homepage-config', employeeController.getHomepageConfig);
router.post('/qa/complete-module', employeeController.qaCompleteModule);
router.post('/qa/reject-requirement', employeeController.qaRejectRequirement);
router.patch('/meetings/:id/notes', employeeController.updateMeetingNotes);
router.patch('/profile', employeeController.updateProfile);
router.get('/calendar-events', employeeController.getCalendarEvents);
router.post('/calendar-events', employeeController.createCalendarEvent);
router.delete('/calendar-events/:id', employeeController.deleteCalendarEvent);

export default router;
