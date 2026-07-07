import express from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as moduleController from '../controllers/moduleController.js';

const router = express.Router();

router.use(requireAuth);
// Only employees need to access their own modules
router.use(requireRole('EMPLOYEE'));

router.get('/', moduleController.getMyModules);
router.post('/:id/start', moduleController.startModule);
router.post('/:id/complete', moduleController.completeModule);

export default router;
