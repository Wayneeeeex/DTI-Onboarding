import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import * as userController from '../controllers/userController.js';

const router = express.Router();

// Require user to be logged in for all user routes
router.use(authenticate);

// Settings routes
router.get('/me/settings', userController.getSettings);
router.patch('/me/settings', userController.updateSettings);

export default router;
