import express from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as adviceController from '../controllers/adviceController.js';

const router = express.Router();

router.use(requireAuth);

// Employee requests advice
router.post('/me', requireRole('EMPLOYEE'), adviceController.requestAdvice);

// Mentor views and resolves requests
router.get('/mentor', requireRole('MENTOR'), adviceController.getMentorRequests);
router.patch('/mentor/:id/resolve', requireRole('MENTOR'), adviceController.resolveRequest);

export default router;
