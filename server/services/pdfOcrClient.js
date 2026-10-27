import { UserCreationError } from './userCreationValidation.js';
import { PDF_IMPORT_DEFAULT_MAX_BYTES } from '../../shared/userImportPolicy.js';

export function pdfImportLimits() {
  const maxBytes = Number(process.env.PDF_OCR_MAX_BYTES || PDF_IMPORT_DEFAULT_MAX_BYTES);
  const maxPages = Number(process.env.PDF_OCR_MAX_PAGES || 10);
  const timeoutSeconds = Number(process.env.PDF_OCR_TIMEOUT_SECONDS || 120);
  if (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > 20 * 1024 * 1024 ||
      !Number.isInteger(maxPages) || maxPages < 1 || maxPages > 20 ||
      !Number.isInteger(timeoutSeconds) || timeoutSeconds < 10 || timeoutSeconds > 180) {
    throw new UserCreationError('PDF processing limits are not configured correctly. Contact your system administrator.', 503);
  }
  return { maxBytes, maxPages, timeoutSeconds };
}

function workerUrl(path) {
  try {
    const base = new URL(process.env.PDF_OCR_URL);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) throw new Error('Invalid worker URL');
    return new URL(path, base);
  } catch {
    throw new UserCreationError('PDF scanning is not configured. You can still create the account manually.', 503);
  }
}

async function workerRequest(path, options, timeoutMs, signal) {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(workerUrl(path), { ...options, redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > 8 * 1024 * 1024) throw new UserCreationError('PDF processing returned too much data. Use a smaller document.', 502);
      chunks.push(chunk);
    }
    const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!response.ok) {
      const status = [400, 408, 413, 415, 422, 429, 504].includes(response.status) ? response.status : 503;
      // Only the trusted internal worker's structured, fixed messages are used.
      throw new UserCreationError(result?.detail?.message || 'PDF processing is temporarily unavailable.', status);
    }
    return result;
  } catch (error) {
    if (error instanceof UserCreationError) throw error;
    if (signal?.aborted) throw new UserCreationError('PDF scan cancelled.', 499);
    if (timeout.aborted) throw new UserCreationError('PDF processing timed out. Try a smaller or clearer document.', 504);
    throw new UserCreationError('The local PDF worker is unavailable. Try again later or create the account manually.', 503);
  }
}

export async function pdfWorkerHealth(signal) {
  const result = await workerRequest('/health', { method: 'GET' }, 3000, signal);
  if (result.status !== 'ok' || result.service !== 'pdf-ocr' ||
      !Number.isInteger(result.limits?.maxBytes) || result.limits.maxBytes < 1024 || result.limits.maxBytes > 20 * 1024 * 1024 ||
      !Number.isInteger(result.limits?.maxPages) || result.limits.maxPages < 1 || result.limits.maxPages > 20) {
    throw new UserCreationError('The PDF worker is not ready.', 503);
  }
  return result;
}

export async function scanPdf(buffer, mode, signal) {
  const limits = pdfImportLimits();
  const result = await workerRequest(`/extract?ocr=${mode}`, {
    method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: buffer
  }, (limits.timeoutSeconds + 35) * 1000, signal);
  if (!Array.isArray(result.pages) || result.pages.length < 1 || result.pages.length > limits.maxPages || result.pageCount !== result.pages.length) {
    throw new UserCreationError('The PDF worker returned an invalid page result.', 502);
  }
  let characters = 0;
  for (let index = 0; index < result.pages.length; index++) {
    const page = result.pages[index];
    if (page.pageNumber !== index + 1 || typeof page.text !== 'string' || !['embedded', 'ocr'].includes(page.method)) {
      throw new UserCreationError('The PDF worker returned an invalid text result.', 502);
    }
    characters += page.text.length;
  }
  if (characters > 200000) throw new UserCreationError('The extracted text exceeds the processing limit.', 422);
  if (!Array.isArray(result.warnings) || result.warnings.some(warning => !warning || typeof warning.code !== 'string' || typeof warning.message !== 'string' || !Number.isInteger(warning.pageNumber))) {
    throw new UserCreationError('The PDF worker returned invalid processing warnings.', 502);
  }
  return result;
}
