import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionCookieOptions } from '../../server/services/sessionCookies.js';

test('session cookies support HTTP NAS, direct HTTPS, and HTTPS proxy override', () => {
  const originalEnv = process.env.NODE_ENV;
  const originalSecure = process.env.COOKIE_SECURE;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.COOKIE_SECURE;
    const http = sessionCookieOptions({ secure: false }, 1000);
    assert.equal(http.secure, false);
    assert.equal(http.httpOnly, true);
    assert.equal(http.sameSite, 'strict');
    assert.equal(http.path, '/');
    assert.equal(http.maxAge, 1000);
    assert.equal(sessionCookieOptions({ secure: true }).secure, true);
    process.env.COOKIE_SECURE = 'true';
    assert.equal(sessionCookieOptions({ secure: false }).secure, true);
    assert.equal(sessionCookieOptions({ secure: false }).maxAge, undefined);
  } finally {
    if (originalEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv;
    if (originalSecure === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = originalSecure;
  }
});
