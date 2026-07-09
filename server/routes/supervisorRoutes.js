import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';

const router = express.Router();
router.use(authenticate);
router.use(requireRole('SUPERVISOR'));

router.get('/supervisees', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.get('/supervisees/:id/checklist', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.post('/meetings', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.patch('/meetings/:id/complete', (req, res) => res.status(501).json({ error: 'Not implemented' }));

export default router;
