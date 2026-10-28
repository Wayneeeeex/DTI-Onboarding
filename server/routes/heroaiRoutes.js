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

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_FILE = path.resolve(__dirname, '../heroai/config.json');

function readLocalHeroAiConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn('[HeroAI Routes] Failed to read config.json locally:', e.message);
  }
  return {
    OLLAMA_SERVER_URL: process.env.OLLAMA_SERVER_URL || 'https://broadway-replace-guestbook-parts.trycloudflare.com',
    LLM_MODEL: process.env.LLM_MODEL || 'llama3',
    EMBED_MODEL: process.env.EMBED_MODEL || 'nomic-embed-text'
  };
}

function writeLocalHeroAiConfig(updates) {
  try {
    const current = readLocalHeroAiConfig();
    const next = { ...current, ...updates };
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf-8');
    return next;
  } catch (e) {
    console.error('[HeroAI Routes] Failed to write config.json locally:', e.message);
    throw e;
  }
}

// Proxy config get/post for Admin settings with resilient local fallback
router.get('/config', async (req, res) => {
  try {
    const response = await fetch(`${HEROAI_URL}/api/config`, {
      signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined
    });
    if (response.ok) {
      const data = await response.json();
      return res.json(data);
    }
  } catch (err) {
    // Python service is down/unreachable; fallback to reading config.json directly
  }

  const localConfig = readLocalHeroAiConfig();
  res.json({
    ollama_server_url: localConfig.OLLAMA_SERVER_URL,
    llm_model: localConfig.LLM_MODEL,
    embed_model: localConfig.EMBED_MODEL
  });
});

router.post('/config', async (req, res) => {
  const { ollama_server_url, llm_model } = req.body || {};
  const localUpdates = {};
  if (ollama_server_url && typeof ollama_server_url === 'string') {
    localUpdates.OLLAMA_SERVER_URL = ollama_server_url.trim();
  }
  if (llm_model && typeof llm_model === 'string') {
    localUpdates.LLM_MODEL = llm_model.trim();
  }

  // Always persist locally to config.json so it takes effect immediately and on startup
  if (Object.keys(localUpdates).length > 0) {
    writeLocalHeroAiConfig(localUpdates);
  }

  try {
    const response = await fetch(`${HEROAI_URL}/api/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
      signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined
    });
    if (response.ok) {
      const data = await response.json();
      return res.json(data);
    }
  } catch (err) {
    // Python service not running; still succeed because local config.json was updated
  }

  const updatedConfig = readLocalHeroAiConfig();
  res.json({
    status: 'ok',
    message: 'Configuration saved to config.json',
    config: {
      ollama_server_url: updatedConfig.OLLAMA_SERVER_URL,
      llm_model: updatedConfig.LLM_MODEL,
      embed_model: updatedConfig.EMBED_MODEL
    }
  });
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

router.get('/view', (req, res) => {
  res.sendFile(path.resolve(__dirname, '../heroai/frontend/index.html'));
});

export default router;
