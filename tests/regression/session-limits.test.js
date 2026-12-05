import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { createSessionService } from '../../server/services/sessionService.js';
import { createAuthenticate } from '../../server/middlewares/authMiddleware.js';
import { generateAccessToken, generateRefreshToken } from '../../server/services/tokenService.js';
import {
  IDLE_TIMEOUT_MS, MAX_SESSION_MS, MAX_SESSION_TOTAL_MS, SESSION_EXTENSION_MS, SESSION_WARNING_MS,
  canExtendSession, sessionExpired, sessionDetails
} from '../../shared/sessionPolicy.js';
import { sessionDeadlines, tokenSessionId } from '../../src/lib/sessionState.js';

function fixture() {
  let time = 1793131200000;
  const rows = new Map();
  let nextId = 0;
  const store = createSessionService({
    now: () => time,
    newId: () => `session-${++nextId}`,
    findOne: async (sql, [id, userId]) => {
      const row = rows.get(id);
      return row?.userId === userId ? { ...row } : null;
    },
    execute: async (sql, args) => {
      if (sql.startsWith('INSERT')) {
        const [id, userId, createdAtMs, lastActivityAtMs, expiresAtMs] = args;
        rows.set(id, { id, userId, createdAtMs, lastActivityAtMs, expiresAtMs, extensionCount: 0, extendedAtMs: null });
      } else if (sql.startsWith('UPDATE') && sql.includes('extensionCount = extensionCount + 1')) {
        const [expiresAtMs, extendedAtMs, id, userId, extensionCount, previousExpiresAtMs] = args;
        const row = rows.get(id);
        if (row?.userId === userId && Number(row.extensionCount || 0) === extensionCount &&
            row.expiresAtMs === previousExpiresAtMs) {
          row.expiresAtMs = expiresAtMs;
          row.extensionCount = Number(row.extensionCount || 0) + 1;
          row.extendedAtMs = extendedAtMs;
        }
      } else if (sql.startsWith('UPDATE')) {
        assert.match(sql, /expiresAtMs > \? AND lastActivityAtMs > \?/);
        const [now, id, userId, expiresAfter, activeAfter] = args;
        const row = rows.get(id);
        if (row?.userId === userId && row.expiresAtMs > expiresAfter && row.lastActivityAtMs > activeAfter) {
          row.lastActivityAtMs = Math.max(row.lastActivityAtMs, now);
        }
      } else if (sql.startsWith('DELETE')) {
        const [id, userId] = args;
        if (rows.get(id)?.userId === userId) rows.delete(id);
      } else assert.fail(`Unexpected SQL: ${sql}`);
    }
  });
  return { store, rows, now: () => time, advance: ms => { time += ms; } };
}

test('policy is 30 minutes idle, 5 hours maximum, with a 2-minute warning', () => {
  assert.equal(IDLE_TIMEOUT_MS, 1800000);
  assert.equal(MAX_SESSION_MS, 18000000);
  assert.equal(SESSION_WARNING_MS, 120000);
  assert.equal(sessionExpired(null), true);
  assert.equal(sessionExpired({}), true);
});

test('a session expires at the exact inactivity boundary, even with a valid JWT', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  f.advance(IDLE_TIMEOUT_MS - 1);
  assert.ok(await f.store.get('user-1', session.id));
  f.advance(1);
  assert.equal(await f.store.get('user-1', session.id), null);
  assert.equal(await f.store.touch('user-1', session.id), null);
  assert.equal(f.rows.get(session.id).lastActivityAtMs, session.createdAtMs);
});

test('checking or refreshing a session never resets inactivity', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  for (let i = 0; i < 29; i++) {
    f.advance(60000);
    const checked = await f.store.get('user-1', session.id);
    assert.equal(checked.lastActivityAtMs, session.createdAtMs);
    assert.equal(checked.expiresAtMs, session.expiresAtMs);
  }
  f.advance(60000);
  assert.equal(await f.store.get('user-1', session.id), null);
});

test('real activity resets idle time but can never extend the 5-hour deadline', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  for (let i = 0; i < 19; i++) {
    f.advance(15 * 60000);
    const active = await f.store.touch('user-1', session.id);
    assert.equal(active.expiresAtMs, session.expiresAtMs);
    assert.equal(active.lastActivityAtMs, f.now());
  }
  f.advance(15 * 60000);
  assert.equal(f.now(), session.expiresAtMs);
  assert.equal(await f.store.touch('user-1', session.id), null);
});

test('an explicit extension adds 3 hours once, never past the 8-hour total cap', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  assert.equal(canExtendSession(session), true);
  const extended = await f.store.extend('user-1', session.id);
  assert.equal(extended.expiresAtMs, session.expiresAtMs + SESSION_EXTENSION_MS);
  assert.equal(extended.expiresAtMs, session.createdAtMs + MAX_SESSION_TOTAL_MS);
  assert.equal(extended.extensionCount, 1);
  assert.equal(sessionDetails(extended, f.now()).canExtend, false);
  assert.equal(await f.store.extend('user-1', session.id), null); // one extension per session
});

test('an extension cannot revive an idle-expired session or cross users', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  assert.equal(await f.store.extend('user-2', session.id), null);
  f.advance(IDLE_TIMEOUT_MS);
  assert.equal(await f.store.extend('user-1', session.id), null);
});

test('device sleep/restart does not reset deadlines; sessions cannot cross users', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  assert.equal(await f.store.get('user-2', session.id), null);
  assert.equal(await f.store.get('user-1', undefined), null);
  f.advance(45 * 60000);
  assert.equal(await f.store.get('user-1', session.id), null);
  assert.equal(await f.store.touch('user-1', session.id), null);
});

test('logout revokes the session shared by old access and refresh tokens', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  await f.store.revoke('user-1', session.id);
  assert.equal(await f.store.get('user-1', session.id), null);
});

test('API authentication rejects expired, revoked, and legacy sessions', async () => {
  const f = fixture();
  const session = await f.store.create('user-1');
  let claims = { userId: 'user-1', sessionId: session.id, role: 'EMPLOYEE' };
  const authenticate = createAuthenticate({ verify: () => claims, sessionStore: f.store });
  let status;
  let allowed = false;
  const res = { status(code) { status = code; return this; }, json() { return this; } };
  const req = { headers: { authorization: 'Bearer signed-token' } };
  await authenticate(req, res, () => { allowed = true; });
  assert.equal(allowed, true);
  assert.equal(req.session.id, session.id);
  f.advance(IDLE_TIMEOUT_MS);
  allowed = false;
  await authenticate(req, res, () => { allowed = true; });
  assert.equal(status, 401);
  assert.equal(allowed, false);
  claims = { userId: 'user-1', role: 'EMPLOYEE' };
  await authenticate(req, res, () => assert.fail('Legacy JWT must not be allowed'));
  assert.equal(status, 401);
});

test('DB outages return 503 rather than silently trusting a signed token', async t => {
  t.mock.method(console, 'error', () => {});
  const authenticate = createAuthenticate({ verify: () => ({ userId: 'user-1', sessionId: 'session-1' }),
    sessionStore: { get: async () => { throw new Error('Database offline'); } } });
  let status;
  const res = { status(code) { status = code; return this; }, json() { return this; } };
  await authenticate({ headers: { authorization: 'Bearer signed-token' } }, res, () => assert.fail('Must fail closed'));
  assert.equal(status, 503);
});

test('access/refresh JWTs and cookies are bound to the original absolute deadline', t => {
  const originalAccess = process.env.JWT_ACCESS_SECRET;
  const originalRefresh = process.env.JWT_REFRESH_SECRET;
  t.after(() => {
    if (originalAccess === undefined) delete process.env.JWT_ACCESS_SECRET;
    else process.env.JWT_ACCESS_SECRET = originalAccess;
    if (originalRefresh === undefined) delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = originalRefresh;
  });
  process.env.JWT_ACCESS_SECRET = 'test-access-secret';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
  const now = Date.now();
  const session = { id: 'session-1', expiresAtMs: now + 60000 };
  const cookies = [];
  const res = { req: {}, cookie: (name, token, options) => cookies.push({ name, token, options }) };
  const access = generateAccessToken({ id: 'user-1', role: 'EMPLOYEE' }, res, session);
  const refresh = generateRefreshToken('user-1', 'token-1', res, session);
  for (const [token, secret] of [[access, 'test-access-secret'], [refresh, 'test-refresh-secret']]) {
    const decoded = jwt.verify(token, secret);
    assert.equal(decoded.sessionId, session.id);
    assert.ok(decoded.exp * 1000 <= session.expiresAtMs);
    assert.equal(tokenSessionId(token), session.id);
  }
  assert.ok(cookies.every(cookie => cookie.options.maxAge <= 60000 && cookie.options.httpOnly));
});

test('browser deadlines account for server clock skew and elapsed time while asleep', () => {
  const serverNow = 1000000;
  const session = { id: 'session-1', lastActivityAtMs: serverNow, expiresAtMs: serverNow + MAX_SESSION_MS };
  const details = { ...sessionDetails(session, serverNow), receivedAt: serverNow + 3600000 };
  const deadlines = sessionDeadlines(details);
  assert.equal(deadlines.idle - details.receivedAt, IDLE_TIMEOUT_MS);
  assert.equal(deadlines.absolute - details.receivedAt, MAX_SESSION_MS);
  assert.ok(details.receivedAt + 31 * 60000 > deadlines.idle);
});
