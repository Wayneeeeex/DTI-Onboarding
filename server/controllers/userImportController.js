import { query, queryOne } from '../utils/db.js';
import { pdfImportLimits, pdfWorkerHealth, scanPdf } from '../services/pdfOcrClient.js';
import { extractSingleEmployee } from '../services/pdfEmployeeExtraction.js';
import { createUserImportDraft, discardUserImportDraft } from '../services/userImportDrafts.js';
import { createUserAccount } from '../services/userCreationService.js';
import { UserCreationError } from '../services/userCreationValidation.js';
import { sessions } from '../services/sessionService.js';
import { PDF_IMPORT_DRAFT_TTL_MS, USER_DIVISIONS } from '../../shared/userImportPolicy.js';

function handleError(error, res) {
  if (res.destroyed || res.headersSent) return;
  if (error instanceof UserCreationError) return res.status(error.status).json({ error: error.message });
  if (error.code === 'ER_NO_SUCH_TABLE') return res.status(503).json({ error: 'PDF imports require database migration 013. Contact your system administrator.' });
  // Avoid dumping worker responses, SQL parameters, or document-derived fields.
  console.error('[userImport] Request failed:', error.code || error.name || 'unknown error');
  return res.status(500).json({ error: 'Unable to complete the PDF import. Your manual creation form is still available.' });
}

export async function importConfig(req, res) {
  try {
    const limits = pdfImportLimits();
    if (!process.env.PDF_OCR_URL) throw new UserCreationError('PDF scanning is not configured. Manual account creation is still available.', 503);
    await query('SELECT id FROM UserImportDraft LIMIT 1', []);
    const worker = await pdfWorkerHealth();
    const effectiveLimit = (local, remote) => local && remote ? Math.min(local, remote) : local || remote;
    res.json({ available: true, maxBytes: effectiveLimit(limits.maxBytes, worker.limits.maxBytes),
      maxPages: effectiveLimit(limits.maxPages, worker.limits.maxPages), previewMinutes: PDF_IMPORT_DRAFT_TTL_MS / 60000 });
  } catch (error) {
    res.json({ available: false, message: error instanceof UserCreationError ? error.message :
      error.code === 'ER_NO_SUCH_TABLE' ? 'Apply database migration 013 before using PDF imports.' : 'PDF scanning is temporarily unavailable. Manual creation is still available.' });
  }
}

export async function previewImport(req, res) {
  const abort = new AbortController();
  const disconnect = () => { if (!res.writableFinished) abort.abort(); };
  res.once('close', disconnect);
  try {
    const mode = req.query.ocr || 'auto';
    if (!['auto', 'always'].includes(mode)) throw new UserCreationError('Choose automatic extraction or full-page OCR.');
    if (!Buffer.isBuffer(req.body) || !req.body.length || !req.body.subarray(0, 1024).toString('latin1').trimStart().startsWith('%PDF-')) {
      throw new UserCreationError('Upload one valid PDF document.');
    }
    // Check the optional migration before spending CPU on a document.
    await query('SELECT id FROM UserImportDraft LIMIT 1', []);
    const document = await scanPdf(req.body, mode, abort.signal);
    if (abort.signal.aborted) return;
    // Processing/requests never extend an idle session. Recheck after OCR.
    if (!await sessions.get(req.user.userId, req.user.sessionId)) throw new UserCreationError('Your session expired. Sign in and scan the PDF again.', 401);
    const preview = extractSingleEmployee(document);
    preview.duplicates = { email: false, employeeId: false };
    if (!preview.blocked) {
      if (preview.fields.email) preview.duplicates.email = !!await queryOne('SELECT id FROM `User` WHERE email = ?', [preview.fields.email]);
      if (preview.fields.employeeId) preview.duplicates.employeeId = !!await queryOne('SELECT id FROM `User` WHERE employeeId = ?', [preview.fields.employeeId]);
      if (preview.duplicates.email) preview.warnings.push({ code: 'DUPLICATE_EMAIL', message: 'The extracted email is already registered. Correct it only if the PDF confirms a different value.' });
      if (preview.duplicates.employeeId) preview.warnings.push({ code: 'DUPLICATE_ID', message: 'The extracted Employee ID is already registered. Existing accounts are never overwritten.' });
      const draft = await createUserImportDraft(req.user);
      preview.draftId = draft.id;
      preview.expiresAt = draft.expiresAt;
      preview.serverNow = draft.serverNow;
    }
    if (!res.destroyed) res.json(preview);
  } catch (error) {
    handleError(error, res);
  } finally {
    if (Buffer.isBuffer(req.body)) req.body.fill(0);
    req.body = undefined;
    res.removeListener('close', disconnect);
  }
}

export async function confirmImport(req, res) {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || body.reviewed !== true) {
      throw new UserCreationError('Review and explicitly confirm this one employee’s details before creating the account.');
    }
    if (!USER_DIVISIONS.includes(body.division)) throw new UserCreationError('Select the employee’s Division manually.');
    if (body.startDate !== undefined && body.startDate !== null && body.startDate !== '' &&
        (typeof body.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.startDate))) {
      throw new UserCreationError('Enter the Official Start Date manually in YYYY-MM-DD format, or leave it blank.');
    }
    const result = await createUserAccount({
      fullName: body.fullName, email: body.email, employeeId: body.employeeId,
      division: body.division, startDate: body.startDate, role: 'EMPLOYEE'
    }, { importDraft: { id: req.params.draftId, adminUserId: req.user.userId, sessionId: req.user.sessionId } });
    res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { handleError(error, res); }
}

export async function discardImport(req, res) {
  try {
    await discardUserImportDraft(req.params.draftId, req.user);
    res.json({ discarded: true });
  } catch (error) { handleError(error, res); }
}
