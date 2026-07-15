import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as supervisorController from '../controllers/supervisorController.js';

const router = express.Router();
router.use(authenticate);
router.use(requireRole('SUPERVISOR'));

router.get('/supervisees', supervisorController.getSupervisees);
router.get('/notifications', supervisorController.getSupervisorNotifications);
router.get('/supervisees/:id/checklist', supervisorController.getSuperviseeChecklist);
router.get('/meetings', supervisorController.getMeetings);
router.post('/meetings', supervisorController.scheduleMeeting);
router.patch('/meetings/:id/complete', supervisorController.completeMeeting);
export default router;
