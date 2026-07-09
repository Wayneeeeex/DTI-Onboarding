import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';

const router = express.Router();
router.use(authenticate);
router.use(requireRole('EMPLOYEE'));

import * as employeeController from '../controllers/employeeController.js';

router.get('/onboarding-kit', employeeController.getOnboardingKit);
router.get('/checklist-pdf', employeeController.getChecklistPdf);
router.get('/certificate', employeeController.getCertificatePdf);

router.get('/checklist', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.post('/requirements/:id/submit', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.get('/peer-partner', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.get('/meetings', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.post('/journal', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.get('/journal', (req, res) => res.status(501).json({ error: 'Not implemented' }));
router.post('/quiz/:id/submit', (req, res) => res.status(501).json({ error: 'Not implemented' }));

export default router;
