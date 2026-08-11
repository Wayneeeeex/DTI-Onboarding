import { supabaseAdmin } from '../utils/supabaseAdmin.js';

export async function getSignedUrl(req, res) {
  try {
    const { path } = req.query;

    if (!path) {
      return res.status(400).json({ error: 'File path is required' });
    }

    if (path.startsWith('/uploads/') || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return res.json({ signedUrl: path });
    }

    if (!supabaseAdmin) {
      return res.json({ signedUrl: path });
    }

    // Generate a signed URL valid for 1 hour (3600 seconds)
    const { data, error } = await supabaseAdmin.storage
      .from('onboarding')
      .createSignedUrl(path, 3600);

    if (error || !data?.signedUrl) {
      console.warn('Supabase signed URL fallback to raw path:', error?.message);
      return res.json({ signedUrl: path });
    }

    res.json({ signedUrl: data.signedUrl });
  } catch (error) {
    console.error('getSignedUrl error:', error);
    res.json({ signedUrl: req.query.path || '#' });
  }
}
