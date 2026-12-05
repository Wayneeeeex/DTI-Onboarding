import { Router } from 'express';
import { login, refresh, logout, getMe, changePassword, verifyTwoFactor, resendTwoFactor, recordActivity, extendSession } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authMiddleware.js';
import { authLimiter } from '../middlewares/rateLimiter.js';

const router = Router();
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

router.post('/login', authLimiter, login);
router.post('/verify-2fa', authLimiter, verifyTwoFactor);
router.post('/resend-2fa', authLimiter, resendTwoFactor);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.post('/activity', authenticate, recordActivity);
router.post('/extend', authenticate, extendSession);
router.post('/change-password', authenticate, changePassword);
router.get('/me', authenticate, getMe);

export default router;
