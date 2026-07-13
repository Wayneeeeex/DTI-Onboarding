import { supabaseAdmin } from '../utils/supabaseAdmin.js';

export async function getSignedUrl(req, res) {
  try {
    const { path } = req.query;

    if (!path) {
      return res.status(400).json({ error: 'File path is required' });
    }

    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'Storage service unavailable' });
    }

    // Generate a signed URL valid for 1 hour (3600 seconds)
    const { data, error } = await supabaseAdmin.storage
      .from('onboarding')
      .createSignedUrl(path, 3600);

    if (error || !data) {
      console.error('Supabase signed URL error:', error);
      return res.status(500).json({ error: 'Failed to generate secure link' });
    }

    res.json({ signedUrl: data.signedUrl });
  } catch (error) {
    console.error('getSignedUrl error:', error);
    res.status(500).json({ error: 'Internal server error while generating secure link' });
  }
}
