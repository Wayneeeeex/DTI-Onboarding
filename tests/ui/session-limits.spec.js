import { test, expect } from '@playwright/test';
import { employee, employeeChecklist, learningModule } from './employee-data.js';

const BASE = Date.parse('2026-10-28T04:00:00Z');
const MINUTE = 60000;
const MAX = 5 * 60 * MINUTE;
const token = `header.${Buffer.from(JSON.stringify({ sessionId: 'session-ui-1' })).toString('base64url')}.signature`;

async function setup(page, { createdAt = BASE, extensionCount = 0 } = {}) {
  const state = {
    now: BASE, lastActivity: BASE, activities: 0, extensions: 0, logouts: 0,
    extensionCount, expiresAt: Math.min(createdAt + MAX + extensionCount * 3 * 60 * MINUTE, createdAt + 8 * 60 * MINUTE)
  };
  await page.clock.install({ time: new Date(BASE) });
  await page.addInitScript(value => {
    localStorage.setItem('dti_onboarding_token', value);
    localStorage.setItem('dti_dpa_notice_ack', 'acknowledged');
  }, token);
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/logout') {
      state.logouts++;
      return route.fulfill({ json: { message: 'Logged out' } });
    }
    if (path.startsWith('/api/auth/')) {
      if (state.now >= state.expiresAt || state.now >= state.lastActivity + 30 * MINUTE) {
        return route.fulfill({ status: 401, json: { error: 'Session expired' } });
      }
      if (path === '/api/auth/activity') {
        state.activities++;
        state.lastActivity = state.now;
      }
      if (path === '/api/auth/extend') {
        if (state.extensionCount >= 1) {
          return route.fulfill({ status: 401, json: { error: 'Session cannot be extended' } });
        }
        state.extensionCount++;
        state.extensions++;
        state.expiresAt = Math.min(state.expiresAt + 3 * 60 * MINUTE, createdAt + 8 * 60 * MINUTE);
      }
      return route.fulfill({ json: { user: employee, session: {
        sessionId: 'session-ui-1', expiresAt: state.expiresAt,
        idleExpiresAt: state.lastActivity + 30 * MINUTE, serverNow: state.now,
        canExtend: state.extensionCount < 1 && state.expiresAt < createdAt + 8 * 60 * MINUTE
      } } });
    }
    const payloads = {
      '/api/modules': { modules: [learningModule] },
      '/api/me/checklist': { employee, checklist: employeeChecklist('PENDING') },
      '/api/me/meetings': { meetings: [] },
      '/api/me/journal': { journals: [] },
      '/api/me/trainings': { trainings: [] },
      '/api/me/calendar-events': { events: [] },
      '/api/me/peer-partner': { peerPartner: null },
      '/api/me/homepage-config': { config: {} }
    };
    return route.fulfill({ json: payloads[path] || {} });
  });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Your next step' })).toBeVisible();
  state.advance = async ms => { state.now += ms; await page.clock.fastForward(ms); };
  return state;
}

test('idle warning appears after 28 minutes and explicit continuation renews it', async ({ page }) => {
  const state = await setup(page);
  await state.advance(28 * MINUTE);
  const warning = page.getByRole('dialog', { name: 'Session ending soon' });
  await expect(warning).toContainText('120 seconds');
  expect(state.activities).toBe(0); // Timers and background dashboard requests are not activity.
  await page.mouse.move(100, 100);
  await expect(warning).toBeVisible(); // Do not dismiss the dialog accidentally on pointer movement.
  await warning.getByRole('button', { name: 'Stay signed in' }).click();
  await expect(warning).toHaveCount(0);
  expect(state.activities).toBe(1);
  expect(state.lastActivity).toBe(BASE + 28 * MINUTE);
});

test('sleep past the inactivity deadline signs out and clears the stored login', async ({ page }) => {
  const state = await setup(page);
  await state.advance(31 * MINUTE);
  await expect(page.getByRole('region', { name: 'Your next step' })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('dti_onboarding_token'))).toBeNull();
  await expect.poll(() => state.logouts).toBe(1);
  expect(state.activities).toBe(0);
});

test('one real gesture records activity once, not a repeating keep-alive', async ({ page }) => {
  const state = await setup(page);
  await page.keyboard.press('Shift');
  await expect.poll(() => state.activities).toBe(1);
  await state.advance(28 * MINUTE);
  await expect(page.getByRole('dialog', { name: 'Session ending soon' })).toBeVisible();
  expect(state.activities).toBe(1);
});

test('5-hour deadline offers a one-time 3-hour extension', async ({ page }) => {
  const state = await setup(page, { createdAt: BASE - MAX + 29 * MINUTE });
  await state.advance(27 * MINUTE);
  const warning = page.getByRole('dialog', { name: 'Session ending soon' });
  await expect(warning).toContainText('session limit');
  await expect(warning.getByRole('button', { name: 'Stay signed in' })).toHaveCount(0);
  await warning.getByRole('button', { name: 'Extend session (+3 hours)' }).click();
  await expect(warning).toHaveCount(0);
  expect(state.extensions).toBe(1);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dti_onboarding_session')));
  expect(stored.canExtend).toBe(false);
  expect(stored.expiresAt).toBe(BASE - MAX + 29 * MINUTE + 8 * 60 * MINUTE);
});

test('8-hour cap warns without a continuation option and then signs out', async ({ page }) => {
  const state = await setup(page, { createdAt: BASE - 8 * 60 * MINUTE + 29 * MINUTE, extensionCount: 1 });
  await state.advance(27 * MINUTE);
  const warning = page.getByRole('dialog', { name: 'Session ending soon' });
  await expect(warning).toContainText('session limit');
  await expect(warning.getByRole('button', { name: 'Stay signed in' })).toHaveCount(0);
  await expect(warning.getByRole('button', { name: /Extend session/ })).toHaveCount(0);
  await state.advance(2 * MINUTE);
  await expect(page.getByRole('region', { name: 'Your next step' })).toHaveCount(0);
  await expect.poll(() => state.logouts).toBe(1);
});
