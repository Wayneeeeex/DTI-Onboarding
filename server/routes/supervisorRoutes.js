import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as supervisorController from '../controllers/supervisorController.js';

const router = express.Router();
router.use(authenticate);
router.use(requireRole('SUPERVISOR', 'ADMIN', 'DEVELOPER'));

router.get('/supervisees', supervisorController.getSupervisees);
router.get('/notifications', supervisorController.getSupervisorNotifications);
router.get('/supervisees/:id/checklist', supervisorController.getSuperviseeChecklist);
router.get('/meetings', supervisorController.getMeetings);
router.get('/meeting-types', supervisorController.getMeetingTypes);
router.get('/learning-videos', supervisorController.getSupervisorLearningVideos);
router.post('/meetings', supervisorController.scheduleMeeting);
router.patch('/meetings/:id/complete', supervisorController.completeMeeting);
router.patch('/meetings/:id/missed', supervisorController.missMeeting);
router.patch('/meetings/:id/postpone', supervisorController.postponeMeeting);
router.patch('/submissions/:id', supervisorController.reviewSuperviseeSubmission);
export default router;
