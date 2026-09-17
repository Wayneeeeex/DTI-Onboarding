import express from 'express';

const router = express.Router();

const HEROAI_URL = (process.env.HEROAI_URL || 'http://127.0.0.1:8002').replace(/\/$/, '');

// Forward chat request to HeroAI FastAPI backend
router.post('/chat', async (req, res) => {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000); // 60s timeout for LLM generation

    const response = await fetch(`${HEROAI_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!response.ok) {
      const errBody = await response.text();
      return res.status(response.status).json({
        answer: "I'm having trouble retrieving policy information right now. Please reach out to HR at hr@dti.gov.ph.",
        escalated: true,
        sources: [],
        suggested_followups: [],
        detail: errBody
      });
    }

    const data = await response.json();
    return res.json(data);
  } catch (err) {
    console.warn('[HeroAI Proxy] Failed to reach HeroAI backend at', HEROAI_URL, ':', err.message);
    return res.status(503).json({
      answer: "HeRO AI assistant is currently warming up or unavailable. Please ensure web_api.py is running.",
      escalated: true,
      sources: [],
      suggested_followups: [],
      error: err.message
    });
  }
});

// Check health of the HeroAI Python service
router.get('/health', async (req, res) => {
  try {
    const response = await fetch(`${HEROAI_URL}/api/health`, {
      signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined
    });
    if (response.ok) {
      return res.json({ status: 'ok', heroai: 'connected', url: HEROAI_URL });
    }
    return res.json({ status: 'degraded', heroai: 'unreachable', url: HEROAI_URL });
  } catch (err) {
    return res.json({ status: 'degraded', heroai: 'offline', error: err.message, url: HEROAI_URL });
  }
});

// Proxy config get/post for Admin settings
router.get('/config', async (req, res) => {
  try {
    const response = await fetch(`${HEROAI_URL}/api/config`, {
      signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined
    });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: 'Could not fetch HeroAI config', message: err.message });
  }
});

router.post('/config', async (req, res) => {
  try {
    const response = await fetch(`${HEROAI_URL}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined
    });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: 'Could not update HeroAI config', message: err.message });
  }
});

router.post('/clear_session', async (req, res) => {
  try {
    const response = await fetch(`${HEROAI_URL}/api/clear_session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined
    });
    const data = await response.json();
    res.json(data);
  } catch (err) {
    res.json({ status: 'ok', note: 'Session cleared locally' });
  }
});

export default router;
