import app from '../server/server.js';
import http from 'http';

let serverInstance = null;
let baseUrl = '';

export async function startTestServer() {
  if (serverInstance) return { baseUrl, server: serverInstance };

  return new Promise((resolve) => {
    // Start on port 0 to get an ephemeral random free port
    serverInstance = http.createServer(app);
    serverInstance.listen(0, '127.0.0.1', () => {
      const port = serverInstance.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve({ baseUrl, server: serverInstance });
    });
  });
}

export async function stopTestServer() {
  if (serverInstance) {
    await new Promise((resolve) => serverInstance.close(resolve));
    serverInstance = null;
  }
}

export async function apiRequest(path, options = {}) {
  const { baseUrl: currentBase } = await startTestServer();
  const url = `${currentBase}${path.startsWith('/') ? path : '/' + path}`;
  
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const config = {
    method: options.method || 'GET',
    headers
  };

  if (options.body) {
    config.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  const res = await fetch(url, config);
  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return {
    status: res.status,
    headers: res.headers,
    body: data,
    rawText: text
  };
}
