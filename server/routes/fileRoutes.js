import express from 'express';
import { authenticate } from '../middlewares/authMiddleware.js';
import * as fileController from '../controllers/fileController.js';

const router = express.Router();

// Require user to be logged in to access files
router.use(authenticate);

router.get('/signed-url', fileController.getSignedUrl);

export default router;
