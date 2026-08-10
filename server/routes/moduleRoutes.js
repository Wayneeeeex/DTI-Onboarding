import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as moduleController from '../controllers/moduleController.js';

const router = express.Router();

router.use(authenticate);
// Only employees need to access their own modules
router.use(requireRole('EMPLOYEE', 'DEVELOPER', 'ADMIN', 'SUPERVISOR', 'PEER_PARTNER'));

router.get('/', moduleController.getMyModules);

// VLE Engine Endpoints
router.post('/reset-progress', moduleController.resetMyProgress);
router.post('/:id/progress', moduleController.updateProgress);
router.post('/:id/upload-url', moduleController.generateUploadUrl);
router.post('/:id/submit', moduleController.submitModule);

export default router;
