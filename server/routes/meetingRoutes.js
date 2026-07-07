import express from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as meetingController from '../controllers/meetingController.js';

const router = express.Router();
router.use(requireAuth);

// Employee/Mentee Routes
router.post('/me', requireRole('EMPLOYEE'), meetingController.requestMeeting);
router.get('/me', requireRole('EMPLOYEE'), meetingController.getMyMeetings);

// Mentor Routes
router.get('/mentor', requireRole('MENTOR'), meetingController.getMentorMeetings);
router.patch('/mentor/:id/status', requireRole('MENTOR'), meetingController.updateMeetingStatus);

export default router;
