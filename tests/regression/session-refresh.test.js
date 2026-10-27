import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { api, getSessionToken, setSessionToken, TOKEN_STORAGE_KEY } from '../../src/lib/api.js';

const originalWindow = globalThis.window;
const originalCustomEvent = globalThis.CustomEvent;
const storage = new Map();
let events;
before(() => {
  globalThis.CustomEvent = class extends Event {
    constructor(type, options = {}) { super(type); this.detail = options.detail; }
  };
  globalThis.window = new EventTarget();
  globalThis.window.localStorage = {
    getItem: key => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key)
  };
  for (const type of ['dti:unauthorized', 'dti:token-refreshed']) {
    globalThis.window.addEventListener(type, event => events.push(event));
  }
});
beforeEach(() => {
  events = [];
  setSessionToken('expired-token');
});
after(() => {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
  if (originalCustomEvent === undefined) delete globalThis.CustomEvent;
  else globalThis.CustomEvent = originalCustomEvent;
});
const response = (status, body) => new Response(JSON.stringify(body), { status });

test('concurrent 401s share one refresh and retry with the new token', async t => {
  let refreshCount = 0;
  let retryCount = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'include');
    if (url.endsWith('/auth/refresh')) {
      refreshCount++;
      return response(200, { accessToken: 'fresh-token' });
    }
    if (options.headers.Authorization === 'Bearer expired-token') return response(401, {});
    assert.equal(options.headers.Authorization, 'Bearer fresh-token');
    retryCount++;
    return response(200, { user: { id: 'employee-1' } });
  });
  await Promise.all([api.auth.me('expired-token'), api.auth.me('expired-token'), api.auth.me('expired-token')]);
  assert.equal(refreshCount, 1);
  assert.equal(retryCount, 3);
  assert.equal(getSessionToken(), 'fresh-token');
  assert.equal(storage.get(TOKEN_STORAGE_KEY), 'fresh-token');
  assert.equal(events.filter(event => event.type === 'dti:token-refreshed').length, 1);
  assert.equal(events.filter(event => event.type === 'dti:unauthorized').length, 0);

  // A component that still holds an old prop must also use the current token.
  await api.auth.me('expired-token');
  assert.equal(refreshCount, 1);
});

test('invalid refresh credentials end the session', async t => {
  t.mock.method(globalThis, 'fetch', async () => response(401, { error: 'Expired' }));
  await assert.rejects(api.auth.me('expired-token'), error => error.status === 401);
  assert.equal(events.filter(event => event.type === 'dti:unauthorized').length, 1);
});

test('failed login does not attempt a refresh or emit a logout event', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    calls++;
    assert.ok(url.endsWith('/auth/login'));
    return response(401, { error: 'Invalid credentials' });
  });
  await assert.rejects(api.auth.login('user@example.com', 'incorrect'), error => error.status === 401);
  assert.equal(calls, 1);
  assert.equal(events.length, 0);
});

test('temporary refresh failures preserve the session and allow a later retry', async t => {
  let unavailable = true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/auth/refresh')) {
      if (unavailable) throw new TypeError('Network unavailable');
      return response(200, { accessToken: 'fresh-token' });
    }
    return response(options.headers.Authorization === 'Bearer fresh-token' ? 200 : 401, {});
  });
  await assert.rejects(api.auth.me('expired-token'), /Network unavailable/);
  assert.equal(getSessionToken(), 'expired-token');
  assert.equal(events.length, 0);
  unavailable = false;
  await api.auth.me('expired-token');
  assert.equal(getSessionToken(), 'fresh-token');
});

test('a request is retried only once if the replacement token is also rejected', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    calls++;
    return url.endsWith('/auth/refresh')
      ? response(200, { accessToken: 'fresh-token' }) : response(401, {});
  });
  await assert.rejects(api.auth.me('expired-token'), error => error.status === 401);
  assert.equal(calls, 3);
  assert.equal(events.filter(event => event.type === 'dti:unauthorized').length, 1);
});

test('logout waits for an in-flight refresh and prevents it from restoring the session', async t => {
  let releaseRefresh;
  let started;
  const refreshStarted = new Promise(resolve => { started = resolve; });
  const refreshFinished = new Promise(resolve => { releaseRefresh = resolve; });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url.endsWith('/auth/refresh')) {
      started();
      await refreshFinished;
      return response(200, { accessToken: 'must-not-be-restored' });
    }
    return response(url.endsWith('/auth/logout') ? 200 : 401, {});
  });
  const request = api.auth.me('expired-token');
  const rejectedRequest = assert.rejects(request, /Session has changed/);
  await refreshStarted;
  const logout = api.auth.logout();
  assert.equal(getSessionToken(), null);
  assert.equal(calls.some(url => url.endsWith('/auth/logout')), false);
  releaseRefresh();
  await Promise.all([rejectedRequest, logout]);
  assert.equal(calls.at(-1), '/api/auth/logout');
  assert.equal(getSessionToken(), null);
  assert.equal(storage.has(TOKEN_STORAGE_KEY), false);
  assert.equal(events.length, 0);
});

test('an old refresh cannot overwrite a newly established login', async t => {
  let releaseRefresh;
  let started;
  const refreshStarted = new Promise(resolve => { started = resolve; });
  const refreshFinished = new Promise(resolve => { releaseRefresh = resolve; });
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/auth/refresh')) {
      started();
      await refreshFinished;
      return response(200, { accessToken: 'old-session' });
    }
    return response(401, {});
  });
  const request = assert.rejects(api.auth.me('expired-token'), /Session has changed/);
  await refreshStarted;
  setSessionToken('new-login');
  releaseRefresh();
  await request;
  assert.equal(getSessionToken(), 'new-login');
  assert.equal(events.length, 0);
});
