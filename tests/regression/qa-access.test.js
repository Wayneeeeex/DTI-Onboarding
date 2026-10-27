import test from 'node:test';
import assert from 'node:assert/strict';
import { requireDevelopmentQa } from '../../server/middlewares/requireDevelopmentQa.js';

test('QA tools only allow developers outside production', () => {
  const originalEnv = process.env.NODE_ENV;
  try {
    for (const environment of ['development', 'production']) {
      process.env.NODE_ENV = environment;
      for (const role of ['EMPLOYEE', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']) {
        let status;
        let allowed = false;
        const res = {
          status(value) { status = value; return this; },
          json() { return this; }
        };
        requireDevelopmentQa({ user: { role } }, res, () => { allowed = true; });
        assert.equal(allowed, environment !== 'production' && role === 'DEVELOPER');
        if (!allowed) assert.equal(status, environment === 'production' ? 404 : 403);
      }
    }
  } finally {
    if (originalEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv;
  }
});
