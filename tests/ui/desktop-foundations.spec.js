import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Every API request is intercepted; these UI tests never modify the real DB.
  await page.route('**/api/**', route => route.fulfill({ status: 500, json: { error: 'Unexpected API request in UI test' } }));
});

test('password visibility is keyboard-operated without submitting the form', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=input');
  const password = page.getByLabel('Password', { exact: true });
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toHaveAccessibleDescription('Use at least eight characters.');
  const reveal = page.getByRole('button', { name: 'Show password' });
  await reveal.focus();
  await page.keyboard.press('Enter');
  await expect(password).toHaveAttribute('type', 'text');
  await expect(page.getByText('Submissions: 0')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(password).toHaveAttribute('type', 'password');
  await expect(reveal).toHaveCSS('outline-style', 'solid');
});

test('dialog traps Tab, closes with Escape, and restores its trigger', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=dialog');
  const trigger = page.getByRole('button', { name: 'Open dialog' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Desktop dialog' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Request deletion' })).toBeFocused();
  await page.getByRole('button', { name: 'Show success', exact: true, includeHidden: true }).evaluate(element => element.focus());
  // Inert background controls cannot take focus at all.
  await expect(dialog.getByRole('button', { name: 'Request deletion' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('nested confirmation defaults to cancel and only confirms once', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=dialog');
  await page.getByRole('button', { name: 'Open dialog' }).click();
  const outer = page.getByRole('dialog', { name: 'Desktop dialog' });
  const request = outer.getByRole('button', { name: 'Request deletion' });
  await request.click();
  const confirmation = page.getByRole('dialog', { name: 'Delete item?' });
  await expect(confirmation.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirmation).toHaveCount(0);
  await expect(outer).toBeVisible();
  await expect(request).toBeFocused();
  await expect(page.getByText('Confirmed actions: 0')).toBeVisible();
  await request.click();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Confirmed actions: 1')).toBeVisible();
});

test('permanent phase deletion is labelled correctly and Cancel sends no delete request', async ({ page }) => {
  let deletions = 0;
  const phase = { id: 'archived-phase', name: 'Archived orientation', order: 1, criteria: [] };
  await page.route('**/api/admin/**', route => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'DELETE') {
      deletions++;
      return route.fulfill({ json: { message: 'Deleted' } });
    }
    if (url.pathname.endsWith('/phases')) return route.fulfill({ json: { phases: url.searchParams.has('archived') ? [phase] : [] } });
    if (url.pathname.endsWith('/modules')) return route.fulfill({ json: { modules: [] } });
    return route.fulfill({ json: { meetingTypes: [] } });
  });
  await page.goto('/tests/ui/fixture.html?case=phases');
  await page.getByRole('button', { name: /Archived Items/ }).click();
  await page.getByTitle('Permanently delete phase', { exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Delete this phase permanently?' });
  await expect(confirmation.getByRole('button', { name: 'Delete phase', exact: true })).toBeVisible();
  await expect(confirmation).toContainText('Archived orientation');
  await expect(confirmation.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  expect(deletions).toBe(0);
  await expect(page.getByText('Archived orientation', { exact: true })).toBeVisible();
});

test('feedback remains visible without browser alerts or stealing focus', async ({ page }) => {
  let browserDialogs = 0;
  page.on('dialog', dialog => { browserDialogs++; dialog.dismiss(); });
  await page.goto('/tests/ui/fixture.html?case=dialog');
  const success = page.getByRole('button', { name: 'Show success', exact: true });
  await success.click();
  await expect(page.getByRole('status')).toContainText('Your changes were saved.');
  await expect(success).toBeFocused();
  await page.getByRole('button', { name: 'Open dialog' }).click();
  await page.getByRole('button', { name: 'Show dialog error' }).click();
  await expect(page.getByRole('alert')).toContainText('An action failed inside the dialog.');
  await expect(page.getByRole('button', { name: 'Show dialog error' })).toBeFocused();
  await page.keyboard.press('Escape');
  await page.getByRole('alert').getByRole('button', { name: 'Dismiss message' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(browserDialogs).toBe(0);
});

test('session reset clears old messages and cancels pending destructive prompts', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=dialog');
  await page.getByRole('button', { name: 'Show error', exact: true }).click();
  await page.getByRole('button', { name: 'Open dialog' }).click();
  await page.getByRole('button', { name: 'Request deletion' }).click();
  // A session event can reset feedback while the background UI is inert.
  await page.getByRole('button', { name: 'Reset feedback', includeHidden: true }).evaluate(element => element.click());
  await expect(page.getByRole('dialog', { name: 'Delete item?' })).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Desktop dialog' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Confirmed actions: 0')).toBeVisible();
});

test('failed settings load offers retry instead of showing assumed defaults', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/users/me/settings', route => {
    requests++;
    return route.fulfill(requests === 1
      ? { status: 503, json: { error: 'Preferences unavailable' } }
      : { json: { settings: { emailNotifications: true, twoFactorEnabled: false } } });
  });
  await page.goto('/tests/ui/fixture.html?case=settings');
  await expect(page.getByRole('alert')).toContainText('Preferences unavailable');
  await expect(page.getByRole('switch')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry loading' }).click();
  await expect(page.getByRole('switch', { name: 'Email Notifications' })).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Two-Factor Authentication (2FA)' })).not.toBeChecked();
});

test('failed save restores confirmed settings and retries the intended change', async ({ page }) => {
  let writes = 0;
  await page.route('**/api/users/me/settings', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { settings: { emailNotifications: true, twoFactorEnabled: true } } });
    writes++;
    return route.fulfill(writes === 1
      ? { status: 503, json: { error: 'Could not save preferences' } }
      : { json: { settings: { emailNotifications: false, twoFactorEnabled: true } } });
  });
  await page.goto('/tests/ui/fixture.html?case=settings');
  const email = page.getByRole('switch', { name: 'Email Notifications' });
  await email.click();
  await expect(page.getByRole('alert')).toContainText('last confirmed settings');
  await expect(email).toBeChecked();
  await expect(page.getByText('All changes saved')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry saving' }).click();
  await expect(email).not.toBeChecked();
  await expect(page.getByRole('status')).toContainText('All changes saved');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(writes).toBe(2);
});

test('settings saves immediately and prevents concurrent edits', async ({ page }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let writes = 0;
  await page.route('**/api/users/me/settings', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { settings: { emailNotifications: true, twoFactorEnabled: true } } });
    writes++;
    await gate;
    return route.fulfill({ json: { settings: { emailNotifications: false, twoFactorEnabled: true } } });
  });
  await page.goto('/tests/ui/fixture.html?case=settings');
  await page.getByRole('switch', { name: 'Email Notifications' }).click();
  await expect(page.getByRole('switch', { name: 'Two-Factor Authentication (2FA)' })).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('Saving changes');
  expect(writes).toBe(1);
  release();
  await expect(page.getByText('All changes saved')).toBeVisible();
});

test('leaving settings does not discard an already requested save', async ({ page }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let writes = 0;
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/users/me/settings', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { settings: { emailNotifications: true, twoFactorEnabled: true } } });
    writes++;
    await gate;
    return route.fulfill({ json: { settings: { emailNotifications: false, twoFactorEnabled: true } } });
  });
  await page.goto('/tests/ui/fixture.html?case=settings');
  await page.getByRole('switch', { name: 'Email Notifications' }).click();
  await expect(page.getByRole('status')).toContainText('Saving changes');
  await page.getByRole('button', { name: 'Leave settings' }).click();
  await expect(page.getByText('Preferences closed')).toBeVisible();
  release();
  expect(writes).toBe(1);
  expect(pageErrors).toEqual([]);
});

test('login recovery uses a labelled keyboard dialog and restores focus', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=login');
  const recovery = page.getByRole('button', { name: 'Forgot password?' });
  await recovery.click();
  const dialog = page.getByRole('dialog', { name: 'Account recovery' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(recovery).toBeFocused();
});

test('privacy acknowledgement cannot be bypassed with Escape', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=privacy');
  const dialog = page.getByRole('dialog', { name: 'Privacy notice' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: 'Background action', includeHidden: true }).evaluate(element => element.focus());
  await expect(dialog.locator('[data-dialog-title]')).toBeFocused();
  await dialog.getByRole('button', { name: 'I have read and acknowledge this privacy notice' }).click();
  await expect(dialog).toHaveCount(0);
});

test('forced password change keeps keyboard focus in the gate', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=password');
  const dialog = page.getByRole('dialog', { name: 'Set your password' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.getByRole('button', { name: 'Background action', includeHidden: true }).evaluate(element => element.focus());
  await expect(dialog.locator('input').first()).toBeFocused();
});
