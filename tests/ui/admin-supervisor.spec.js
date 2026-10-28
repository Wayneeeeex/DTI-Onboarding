import { test, expect } from '@playwright/test';

const employee = { id: 'employee-1', employeeId: 'DTI-001', fullName: 'Alex Santos', email: 'alex@example.test', division: 'Operations', role: 'EMPLOYEE', startDate: '2026-01-01', currentPhase: 'Orientation', progressPercent: 0, stepsTotal: 1, stepsComplete: 0 };
const checklist = { supervisee: employee, checklist: [{ id: 'phase-1', name: 'Orientation', isCurrent: true, criteria: [], requirements: [{ id: 'req-1', title: 'Medical certificate', type: 'FILE_UPLOAD', status: 'PENDING', submissionId: 'submission-1', filePath: 'requirements/test.pdf' }] }] };
const module = { id: 'module-1', title: 'Orientation quiz', type: 'QUIZ', order: 1, requirements: [] };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    const paths = {
      '/api/supervisor/supervisees': { supervisees: [employee], total: 1 },
      '/api/supervisor/supervisees/employee-1/checklist': checklist,
      '/api/supervisor/meetings': { meetings: [], total: 0 },
      '/api/supervisor/meeting-types': { meetingTypes: [{ id: 'type-1', code: 'ORIENTATION', label: 'Orientation', isSystem: true }] },
      '/api/admin/users': { users: [employee], total: 1 },
      '/api/admin/users/roster': { users: [employee] },
      '/api/admin/user-deletion-audits': { audits: [], total: 0 },
      '/api/admin/modules': { modules: [module] },
      '/api/admin/phases': { phases: [] },
    };
    const json = paths[url.pathname];
    return route.fulfill({ status: json && route.request().method() === 'GET' ? 200 : 500, json: json || { error: 'Unexpected test API request' } });
  });
});

test('supervisor instructions match read-only document permissions', async ({ page }) => {
  await page.goto('/tests/ui/fixture.html?case=reviews-supervisor');
  await expect(page.getByText(/Administrators review documents and record milestones/)).toBeVisible();
  await page.getByRole('heading', { name: employee.fullName }).click();
  const details = page.getByRole('dialog', { name: 'Employee progress details' });
  await expect(details.getByText('Awaiting review', { exact: true })).toBeVisible();
  await expect(details.getByRole('button', { name: /Review document|Edit review/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
});

test('admin revision requires instructions, preserves failed drafts and protects in-flight saves', async ({ page }, testInfo) => {
  let requests = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/admin/submissions/submission-1', async route => {
    requests++;
    if (requests === 1) return route.fulfill({ status: 500, json: { error: 'Review service unavailable' } });
    await gate;
    return route.fulfill({ json: { success: true } });
  });
  await page.goto('/tests/ui/fixture.html?case=reviews-admin');
  await page.getByRole('heading', { name: employee.fullName }).click();
  await page.getByRole('button', { name: 'Review document', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review employee document' });
  await expect(review.getByText('Alex Santos — Medical certificate')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('document-review.png') });
  await review.getByRole('button', { name: /Request Revision/ }).first().click();
  await review.getByRole('button', { name: 'Request revision', exact: true }).last().click();
  await expect(review.getByRole('alert')).toContainText('Explain what');
  expect(requests).toBe(0);
  const feedback = review.getByLabel('Revision instructions (required)');
  await feedback.fill('Please upload the signed certificate.');
  await review.getByRole('button', { name: 'Request revision', exact: true }).last().click();
  await expect(review.getByRole('alert')).toContainText('Review service unavailable');
  await expect(feedback).toHaveValue('Please upload the signed certificate.');
  await review.getByRole('button', { name: 'Request revision', exact: true }).last().click();
  await expect(review).toHaveAttribute('aria-busy', 'true');
  await page.keyboard.press('Escape');
  await expect(review).toBeVisible();
  await expect(feedback).toBeDisabled();
  release();
  await expect(review).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Employee progress details' })).toBeVisible();
  expect(requests).toBe(2);
});

test('meeting errors retain date and employee selections and allow retry', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-28T04:00:00Z') });
  let attempts = 0;
  await page.route('**/api/supervisor/meetings', route => {
    if (route.request().method() === 'GET') return route.fallback();
    attempts++;
    return route.fulfill(attempts === 1 ? { status: 500, json: { error: 'Scheduling unavailable' } } : { json: { meeting: { id: 'meeting-1' } } });
  });
  await page.goto('/tests/ui/fixture.html?case=meetings');
  await page.getByRole('button', { name: /Schedule/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule meeting' });
  await dialog.getByLabel('Scheduled date and time').fill('2026-11-15T10:00');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Scheduling unavailable');
  await expect(dialog.getByLabel('Select employee')).toHaveValue(employee.id);
  await expect(dialog.getByLabel('Scheduled date and time')).toHaveValue('2026-11-15T10:00');
  await dialog.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(attempts).toBe(2);
});

test('meeting picker blocks previous and future years while preserving eligibility limits', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-28T04:00:00Z') });
  await page.goto('/tests/ui/fixture.html?case=meetings');
  await page.getByRole('button', { name: /Schedule/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Schedule meeting' });
  const date = dialog.getByLabel('Scheduled date and time');
  const save = dialog.getByRole('button', { name: 'Schedule', exact: true });
  await expect(date).toHaveAttribute('min', '2026-01-01T00:00');
  await expect(date).toHaveAttribute('max', '2026-12-31T23:59');
  for (const value of ['2025-12-31T23:59', '2027-01-01T00:00']) {
    await date.fill(value);
    await expect(dialog.getByRole('alert')).toContainText('within 2026');
    await expect(save).toBeDisabled();
  }
  await date.fill('2026-12-31T23:59');
  await expect(save).toBeEnabled();
  await dialog.getByRole('button', { name: 'Close schedule meeting' }).first().click();
  await page.route('**/api/supervisor/supervisees', route => route.fulfill({ json: { supervisees: [{ ...employee, startDate: '2027-01-01' }], total: 1 } }));
  await page.reload();
  await page.getByRole('button', { name: /Schedule/ }).click();
  await expect(date).toHaveAttribute('min', '2027-01-01T00:00');
  await expect(dialog.getByRole('alert')).toContainText('not eligible');
  await expect(save).toBeDisabled();
});

test('rescheduling uses the same current-year limits', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-28T04:00:00Z') });
  await page.route('**/api/supervisor/meetings?*', route => route.fulfill({ json: { meetings: [{ id: 'meeting-1', employeeId: employee.id, employee, meetingType: 'ORIENTATION', status: 'SCHEDULED', scheduledAt: '2027-01-15T10:00:00' }], total: 1 } }));
  await page.goto('/tests/ui/fixture.html?case=meetings');
  await page.getByRole('button', { name: 'Postpone', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Reschedule meeting' });
  const date = dialog.getByLabel('New date and time');
  await expect(date).toHaveAttribute('min', '2026-01-01T00:00');
  await expect(date).toHaveAttribute('max', '2026-12-31T23:59');
  await expect(dialog.getByRole('button', { name: 'Save New Schedule' })).toBeDisabled();
  await date.fill('2026-12-31T23:59');
  await expect(dialog.getByRole('button', { name: 'Save New Schedule' })).toBeEnabled();
});

test('quiz load failure blocks edits and save until a successful retry', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/admin/modules/module-1/quiz', route => {
    attempts++;
    return route.fulfill(attempts === 1 ? { status: 500, json: { error: 'Quiz unavailable' } } : { json: { quiz: { questions: [{ question: 'What is onboarding?', options: ['Orientation', 'Other'], answerIndex: 0 }] } } });
  });
  await page.goto('/tests/ui/fixture.html?case=admin-modules');
  await page.getByRole('button', { name: /Setup Quiz|Edit Quiz|Quiz/ }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Quiz builder' });
  await expect(dialog.getByRole('alert')).toContainText('Quiz unavailable');
  await expect(dialog.getByRole('button', { name: 'Save Quiz Details' })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: '+ Add Question Card', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Retry loading questions' }).click();
  await expect(dialog.locator('input').first()).toHaveValue('What is onboarding?');
  await expect(dialog.getByRole('button', { name: 'Save Quiz Details' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('account deletion preserves employee-ID confirmation and cancels without a request', async ({ page }) => {
  let deletions = 0;
  await page.route('**/api/admin/users/employee-1', route => {
    if (route.request().method() === 'DELETE') deletions++;
    return route.fulfill({ json: { success: true } });
  });
  await page.goto('/tests/ui/fixture.html?case=users');
  await page.getByRole('button', { name: 'Delete User', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete user account' });
  const remove = dialog.getByRole('button', { name: 'Delete User', exact: true });
  await expect(remove).toBeDisabled();
  await dialog.getByLabel(/Type the Employee ID/).fill('wrong');
  await expect(remove).toBeDisabled();
  await dialog.getByLabel(/Type the Employee ID/).fill(employee.employeeId);
  await expect(remove).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(deletions).toBe(0);
});

test('user editor retains failed changes and restores keyboard focus on close', async ({ page }) => {
  await page.route('**/api/admin/users/employee-1', route => route.fulfill({ status: 500, json: { error: 'Account update unavailable' } }));
  await page.goto('/tests/ui/fixture.html?case=users');
  const trigger = page.getByRole('button', { name: 'Edit User', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Edit user details' });
  await dialog.getByLabel('Full Name', { exact: true }).fill('Alex Updated');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Account update unavailable');
  await expect(dialog.getByLabel('Full Name', { exact: true })).toHaveValue('Alex Updated');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});
