import { supabaseAdmin } from '../utils/supabaseAdmin.js';
import { query } from '../utils/db.js';
import { canAccessFile } from '../services/fileAccess.js';
import { signLocalFile } from '../services/localFileLinks.js';

export async function getSignedUrl(req, res) {
  try {
    const { path } = req.query;

    if (typeof path !== 'string' || !path) {
      return res.status(400).json({ error: 'File path is required' });
    }

    // External/public links are returned as links; no privileged storage access.
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return res.json({ signedUrl: path });
    }

    if (!await canAccessFile(path, req.user, { query })) {
      return res.status(403).json({ error: 'You do not have access to this file' });
    }
    if (path.startsWith('/uploads/')) {
      return res.json({ signedUrl: signLocalFile(path) });
    }

    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'File storage is not configured' });
    }

    // Generate a signed URL valid for 1 hour (3600 seconds)
    const { data, error } = await supabaseAdmin.storage
      .from('onboarding')
      .createSignedUrl(path, 3600);

    if (error || !data?.signedUrl) {
      console.warn('Supabase signed URL failed:', error?.message);
      return res.status(502).json({ error: 'Unable to create a download link' });
    }

    res.json({ signedUrl: data.signedUrl });
  } catch (error) {
    console.error('getSignedUrl error:', error);
    res.status(500).json({ error: 'Unable to create a download link' });
  }
}
