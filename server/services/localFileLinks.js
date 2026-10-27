import { createHmac, timingSafeEqual } from 'node:crypto';

function signature(filePath, expires) {
  const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error('File signing secret is not configured');
  return createHmac('sha256', secret).update(`file-download:${expires}:${filePath}`).digest('hex');
}

export function signLocalFile(filePath) {
  const expires = String(Date.now() + 5 * 60 * 1000);
  return `${filePath}?expires=${expires}&signature=${signature(filePath, expires)}`;
}

export function verifyLocalFile(filePath, expires, suppliedSignature) {
  if (typeof expires !== 'string' || !/^\d+$/.test(expires) || Number(expires) <= Date.now() ||
      typeof suppliedSignature !== 'string' || !/^[a-f0-9]{64}$/.test(suppliedSignature)) return false;
  return timingSafeEqual(Buffer.from(signature(filePath, expires), 'hex'), Buffer.from(suppliedSignature, 'hex'));
}

// Runs before every static /uploads handler, including the copy under dist/.
export function protectRequirementDownloads(req, res, next) {
  let pathname;
  try {
    pathname = decodeURIComponent(req.path);
  } catch {
    return res.status(400).json({ error: 'Invalid file path' });
  }
  if (/[\\%]/.test(pathname) || pathname.includes('\0') || pathname.includes('//') ||
      pathname.split('/').some(part => part === '.' || part === '..')) {
    return res.status(400).json({ error: 'Invalid file path' });
  }
  if (!pathname.toLowerCase().startsWith('/requirements/')) return next();
  try {
    if (verifyLocalFile(`/uploads${pathname}`, req.query.expires, req.query.signature)) {
      res.setHeader('Cache-Control', 'private, no-store');
      return next();
    }
  } catch (error) {
    console.error('File download verification failed:', error.message);
  }
  return res.status(403).json({ error: 'A valid download link is required' });
}
