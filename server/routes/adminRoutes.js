import express from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { requireRole } from '../middlewares/requireRole.js';
import * as adminController from '../controllers/adminController.js';

const router = express.Router();

// Protect all admin routes
router.use(requireAuth);
router.use(requireRole('ADMIN'));

router.post('/users', adminController.createUser);
router.get('/users', adminController.getUsers);
router.patch('/users/:id/mentor', adminController.assignMentor);

export default router;
