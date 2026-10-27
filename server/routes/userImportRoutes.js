import express from 'express';
import rateLimit from 'express-rate-limit';
import { importConfig, previewImport, confirmImport, discardImport } from '../controllers/userImportController.js';
import { pdfImportLimits } from '../services/pdfOcrClient.js';
import { UserCreationError } from '../services/userCreationValidation.js';
import { queryOne } from '../utils/db.js';

const router = express.Router();
let scanning = false;
const previewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 8, keyGenerator: req => req.user.userId,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'PDF scan limit reached. Wait a few minutes before trying again.' }
});

router.use(async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    // A role downgrade must take effect here without waiting for JWT refresh.
    const actor = await queryOne('SELECT role FROM `User` WHERE id = ?', [req.user.userId]);
    if (actor?.role !== 'ADMIN' && (actor?.role !== 'DEVELOPER' || process.env.NODE_ENV === 'production')) {
      return res.status(403).json({ error: 'Only administrators can import employee accounts.' });
    }
    next();
  } catch {
    res.status(503).json({ error: 'Unable to verify import permissions. Please try again.' });
  }
});
router.param('draftId', (req, res, next, id) => {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) {
    return res.status(400).json({ error: 'Invalid PDF preview identifier.' });
  }
  next();
});
router.get('/config', importConfig);
router.post('/preview', previewLimiter, (req, res, next) => {
  try {
    if (!req.is('application/pdf') || (req.headers['content-encoding'] || 'identity').toLowerCase() !== 'identity') {
      return res.status(415).json({ error: 'Upload one uncompressed PDF file.' });
    }
    const { maxBytes } = pdfImportLimits();
    if (scanning) return res.status(429).json({ error: 'Another PDF scan is running. Please try again shortly.' });
    scanning = true;
    let released = false;
    const release = () => { if (!released) { released = true; scanning = false; } };
    res.once('finish', release);
    res.once('close', release);
    const uploadTimeout = setTimeout(() => {
      if (!res.headersSent) res.status(408).json({ error: 'PDF upload timed out. Please try again.' });
      req.destroy();
    }, 30000);
    const clearUploadTimeout = () => clearTimeout(uploadTimeout);
    req.once('end', clearUploadTimeout);
    res.once('close', clearUploadTimeout);
    express.raw({ type: 'application/pdf', limit: maxBytes, inflate: false })(req, res, error => {
      clearUploadTimeout();
      if (error) {
        if (res.headersSent || res.destroyed) return;
        return res.status(error.type === 'entity.too.large' ? 413 : 400).json({ error: error.type === 'entity.too.large'
          ? `PDF exceeds the ${Math.round(maxBytes / 1024 / 1024)} MiB limit.` : 'The PDF upload could not be read.' });
      }
      next();
    });
  } catch (error) {
    res.status(error instanceof UserCreationError ? error.status : 500).json({ error: error instanceof UserCreationError ? error.message : 'PDF upload is unavailable.' });
  }
}, previewImport);
router.post('/:draftId/confirm', (req, res, next) => {
  if (!req.is('application/json')) return res.status(415).json({ error: 'Send one reviewed account as JSON.' });
  express.json({ limit: '16kb', inflate: false })(req, res, error => {
    if (error) return res.status(error.type === 'entity.too.large' ? 413 : 400).json({ error: 'The confirmation body is invalid or too large.' });
    next();
  });
}, confirmImport);
router.delete('/:draftId', discardImport);

export default router;
