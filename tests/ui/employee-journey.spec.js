import { test, expect } from '@playwright/test';
import { employee, learningModule, quizModule, employeeChecklist } from './employee-data.js';

test.use({ timezoneId: 'Asia/Manila' });

async function mockEmployeeApi(page, options = {}) {
  const state = {
    checklist: employeeChecklist(options.requirementStatus || 'NOT_STARTED'),
    progressWrites: [], uploadRequests: 0, uploaded: false, unexpectedRequests: []
  };
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/progress') && request.method() === 'POST') {
      const body = request.postDataJSON();
      state.progressWrites.push(body.status);
      if (body.status === 'IN_PROGRESS' && options.startGate) await options.startGate;
      if (body.status === 'IN_PROGRESS' && options.failFirstStart && state.progressWrites.filter(status => status === 'IN_PROGRESS').length === 1) {
        return route.fulfill({ status: 503, json: { error: 'Module status could not be saved' } });
      }
      return route.fulfill(body.status === 'COMPLETED' && options.failCompletion
        ? { status: 503, json: { error: 'Completion could not be saved' } }
        : { json: { progress: { status: body.status } } });
    }
    if (path.endsWith('/upload-url')) return route.fulfill({ json: { fallback: true } });
    if (path.endsWith('/upload') && request.method() === 'POST') {
      state.uploadRequests++;
      if (options.uploadGate) await options.uploadGate;
      if (options.failFirstUpload && state.uploadRequests === 1) {
        return route.fulfill({ status: 503, json: { error: 'Upload temporarily unavailable' } });
      }
      const fileName = request.postDataJSON().fileName;
      const filePath = `/uploads/requirements/employee-a_req-identity_123_${fileName}`;
      const submission = { id: 'submission-1', requirementId: 'req-identity', userId: employee.id,
        status: 'PENDING', filePath, feedback: null, submittedAt: '2026-10-27 14:00:00', reviewedAt: null };
      Object.assign(state.checklist[0].requirements[0], { status: 'PENDING', filePath, feedback: null });
      state.uploaded = true;
      return route.fulfill({ json: { path: filePath, submission } });
    }
    if (path === '/api/me/checklist') return route.fulfill(state.uploaded && options.failRefresh
      ? { status: 503, json: { error: 'Checklist temporarily unavailable' } }
      : { json: { employee, checklist: state.checklist } });
    const responses = {
      '/api/auth/me': { user: employee },
      '/api/modules': { modules: [learningModule] },
      '/api/me/meetings': { meetings: [] },
      '/api/me/journal': { journals: [] },
      '/api/me/trainings': { trainings: [] },
      '/api/me/calendar-events': { events: [] },
      '/api/me/peer-partner': { peerPartner: null },
      '/api/me/homepage-config': { config: {} }
    };
    if (responses[path]) return route.fulfill({ json: responses[path] });
    state.unexpectedRequests.push(path);
    return route.fulfill({ status: 500, json: { error: 'Unexpected request in employee UI test' } });
  });
  return state;
}

const file = { name: 'identity.pdf', mimeType: 'application/pdf', buffer: Buffer.from('Test employee document') };
const openLearning = async page => {
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
};

test('dashboard presents a revision before unfinished learning and uses accurate afternoon wording', async ({ page }) => {
  await mockEmployeeApi(page);
  await page.clock.setFixedTime(new Date('2026-10-27T06:00:00Z'));
  await page.goto('/tests/ui/fixture.html?case=journey-dashboard');
  await expect(page.getByRole('heading', { name: 'Good afternoon, Test.' })).toBeVisible();
  const next = page.getByRole('region', { name: 'Your next step' });
  await expect(next).toContainText('Identity document');
  await expect(next).toContainText('Please upload a clearer copy.');
  await next.getByRole('button', { name: 'Review requested changes' }).click();
  await expect(page.getByLabel('Chosen next step')).toContainText('req-identity');
  await expect(page.getByText('above cohort avg.', { exact: true })).toHaveCount(0);
});

test('the real employee dashboard opens and focuses the requested checklist task', async ({ page }, testInfo) => {
  const state = await mockEmployeeApi(page, { requirementStatus: 'REJECTED_NEEDS_REVISION' });
  await page.addInitScript(() => {
    localStorage.setItem('dti_onboarding_token', 'desktop-ui-test-token');
    localStorage.setItem('dti_dpa_notice_ack', 'acknowledged');
  });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Your next step' })).toContainText('Identity document');
  await page.screenshot({ path: testInfo.outputPath('employee-dashboard.png') });
  await page.getByRole('region', { name: 'Your next step' }).getByRole('button', { name: 'Review requested changes' }).click();
  const requirement = page.locator('#requirement-req-identity');
  await expect(requirement).toBeFocused();
  await expect(requirement).toContainText('Changes requested');
  expect(state.unexpectedRequests).toEqual([]);
});

test('Continue learning on the real dashboard restores the employee lesson after switching pages', async ({ page }) => {
  await mockEmployeeApi(page, { requirementStatus: 'PENDING' });
  await page.addInitScript(() => {
    localStorage.setItem('dti_onboarding_token', 'desktop-ui-test-token');
    localStorage.setItem('dti_dpa_notice_ack', 'acknowledged');
  });
  await page.goto('/');
  await page.getByRole('region', { name: 'Your next step' }).getByRole('button', { name: 'Continue learning' }).click();
  await page.getByRole('button', { name: 'Start learning', exact: true }).click();
  await page.getByRole('button', { name: /Next Lesson \(2\/3\)/ }).click();
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('region', { name: 'Your next step' }).getByRole('button', { name: 'Continue learning' }).click();
  await expect(page.getByRole('heading', { name: 'Our services', exact: true })).toBeVisible();
});

test('upload shows the limit, filename, busy state, and confirmed review status', async ({ page }) => {
  let release;
  const uploadGate = new Promise(resolve => { release = resolve; });
  const state = await mockEmployeeApi(page, { uploadGate });
  await page.goto('/tests/ui/fixture.html?case=journey-checklist');
  const requirement = page.locator('#requirement-req-identity');
  await expect(requirement).toContainText('Maximum file size: 30 MB.');
  await requirement.getByLabel('Upload document for Identity document').setInputFiles(file);
  await expect(requirement.getByRole('status')).toContainText('Uploading: identity.pdf');
  await expect(requirement.getByRole('button', { name: 'Uploading...' })).toBeDisabled();
  release();
  await expect(requirement.getByRole('status')).toContainText('Submitted: identity.pdf. Awaiting review.');
  await expect(requirement).toContainText('Your onboarding team will review this submission.');
  expect(state.uploadRequests).toBe(1);
});

test('an oversized upload is rejected before any upload request', async ({ page }) => {
  const state = await mockEmployeeApi(page);
  await page.goto('/tests/ui/fixture.html?case=journey-checklist');
  const requirement = page.locator('#requirement-req-identity');
  await requirement.getByLabel('Upload document for Identity document').setInputFiles({
    ...file, name: 'too-large.pdf', buffer: Buffer.alloc(30 * 1024 * 1024 + 1)
  });
  await expect(requirement.getByRole('alert')).toContainText('exceeds the 30 MB limit');
  await expect(requirement).toContainText('Not submitted');
  expect(state.uploadRequests).toBe(0);
});

test('failed uploads keep the task unsubmitted and allow the same file to be selected again', async ({ page }) => {
  const state = await mockEmployeeApi(page, { failFirstUpload: true });
  await page.goto('/tests/ui/fixture.html?case=journey-checklist');
  const requirement = page.locator('#requirement-req-identity');
  const input = requirement.getByLabel('Upload document for Identity document');
  await input.setInputFiles(file);
  await expect(requirement.getByRole('alert')).toContainText('Upload temporarily unavailable');
  await expect(requirement).toContainText('Not submitted');
  await input.setInputFiles(file);
  await expect(requirement.getByRole('status')).toContainText('Awaiting review');
  expect(state.uploadRequests).toBe(2);
});

test('a failed refresh does not erase a submission already confirmed by the server', async ({ page }) => {
  await mockEmployeeApi(page, { failRefresh: true });
  await page.goto('/tests/ui/fixture.html?case=journey-checklist');
  const requirement = page.locator('#requirement-req-identity');
  await requirement.getByLabel('Upload document for Identity document').setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText("couldn't refresh your checklist");
  await expect(requirement.getByRole('status')).toContainText('Submitted: identity.pdf. Awaiting review.');
});

test('review wording separates employee submissions from team confirmations', async ({ page }) => {
  await mockEmployeeApi(page, { requirementStatus: 'PENDING' });
  await page.goto('/tests/ui/fixture.html?case=journey-checklist');
  await expect(page.getByText('Review of Identity document', { exact: true })).toBeVisible();
  await expect(page.getByText('Your onboarding team reviews the document after you submit it.', { exact: true })).toBeVisible();
  await expect(page.getByText('Approve: Identity document', { exact: true })).toHaveCount(0);
  await expect(page.locator('#requirement-req-identity')).toContainText('Awaiting review');
});

test('learning resumes the last viewed lesson after reopening and reload', async ({ page }) => {
  const state = await mockEmployeeApi(page);
  await page.goto('/tests/ui/fixture.html?case=journey-learning');
  await openLearning(page);
  await page.getByRole('button', { name: 'Start learning', exact: true }).click();
  await page.getByRole('button', { name: /Next Lesson \(2\/3\)/ }).click();
  await expect(page.getByRole('heading', { name: 'Our services', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Back to all modules/ }).click();
  await openLearning(page);
  await expect(page.getByRole('heading', { name: 'Our services', exact: true })).toBeVisible();
  await page.reload();
  await openLearning(page);
  await expect(page.getByRole('heading', { name: 'Our services', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Overview/ }).click();
  await expect(page.getByRole('button', { name: 'Continue learning', exact: true })).toBeVisible();
  expect(state.progressWrites).not.toContain('COMPLETED');
});

test('saved lesson positions are not shared between employees on the same computer', async ({ page }) => {
  await mockEmployeeApi(page);
  await page.goto('/tests/ui/fixture.html?case=journey-learning');
  await openLearning(page);
  await page.getByRole('button', { name: 'Start learning', exact: true }).click();
  await page.getByRole('button', { name: /Next Lesson \(2\/3\)/ }).click();
  await page.getByRole('button', { name: 'Switch employee' }).click();
  await expect(page.getByRole('button', { name: 'Start learning', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Our services', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Switch employee' }).click();
  await expect(page.getByRole('heading', { name: 'Our services', exact: true })).toBeVisible();
});

test('opening the last lesson does not complete the module; Finish requires server confirmation', async ({ page }) => {
  const state = await mockEmployeeApi(page, { failCompletion: true });
  await page.goto('/tests/ui/fixture.html?case=journey-learning');
  await openLearning(page);
  await page.getByRole('button', { name: 'Start learning', exact: true }).click();
  await page.getByRole('button', { name: /Next Lesson \(2\/3\)/ }).click();
  await page.getByRole('button', { name: /Next Lesson \(3\/3\)/ }).click();
  expect(state.progressWrites).not.toContain('COMPLETED');
  await page.getByRole('button', { name: /Finish & Complete Module/ }).click();
  await expect(page.getByRole('alert')).toContainText('Completion could not be saved');
  await expect(page.getByRole('heading', { name: 'Next steps', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Finish & Complete Module/ })).toBeEnabled();
  await page.reload();
  await openLearning(page);
  await expect(page.getByRole('button', { name: /Finish & Complete Module/ })).toBeEnabled();
});

test('completed modules remain completed when lessons are revisited', async ({ page }) => {
  const state = await mockEmployeeApi(page);
  await page.goto('/tests/ui/fixture.html?case=journey-learning&variant=completed');
  await page.getByRole('heading', { name: 'Welcome guide', exact: true }).click();
  await page.getByRole('button', { name: 'Review module', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Start here', exact: true })).toBeVisible();
  expect(state.progressWrites).toEqual([]);
});

test('Finish waits for an in-flight start save so it cannot downgrade completion', async ({ page }) => {
  let release;
  const startGate = new Promise(resolve => { release = resolve; });
  const state = await mockEmployeeApi(page, { startGate });
  await page.goto('/tests/ui/fixture.html?case=journey-learning&variant=fresh');
  await openLearning(page);
  await page.getByRole('button', { name: 'Start learning', exact: true }).click();
  await page.getByRole('button', { name: /Next Lesson \(2\/3\)/ }).click();
  await page.getByRole('button', { name: /Next Lesson \(3\/3\)/ }).click();
  await page.getByRole('button', { name: /Finish & Complete Module/ }).click();
  expect(state.progressWrites).toEqual(['IN_PROGRESS']);
  release();
  await expect(page.getByRole('status').filter({ hasText: 'marked as completed' })).toBeVisible();
  expect(state.progressWrites).toEqual(['IN_PROGRESS', 'COMPLETED']);
});

test('a failed module status update offers retry without losing the lesson', async ({ page }) => {
  const state = await mockEmployeeApi(page, { failFirstStart: true });
  await page.goto('/tests/ui/fixture.html?case=journey-learning&variant=fresh');
  await openLearning(page);
  await page.getByRole('button', { name: 'Start learning', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Module status could not be saved');
  await expect(page.getByRole('heading', { name: 'Start here', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Retry status update' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('In Progress', { exact: true })).toBeVisible();
  expect(state.progressWrites).toEqual(['IN_PROGRESS', 'IN_PROGRESS']);
});

test('quiz lessons lead to the assessment and never use generic completion', async ({ page }) => {
  const state = await mockEmployeeApi(page);
  await page.goto('/tests/ui/fixture.html?case=journey-learning&variant=quiz');
  await openLearning(page);
  await page.getByRole('button', { name: /Quiz preparation/ }).click();
  await page.getByRole('button', { name: /Next Lesson \(2\/2\)/ }).click();
  await page.getByRole('button', { name: 'Take quiz', exact: true }).click();
  await expect(page.getByText('Quiz assessment opened', { exact: true })).toBeVisible();
  expect(state.progressWrites).not.toContain('COMPLETED');
});

test('learning remains usable if the browser cannot save a position', async ({ page }) => {
  await mockEmployeeApi(page);
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('dti_learning_v2:')) throw new Error('Storage unavailable');
      return original.call(this, key, value);
    };
  });
  await page.goto('/tests/ui/fixture.html?case=journey-learning');
  await openLearning(page);
  await page.getByRole('button', { name: 'Start learning', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Your place could not be saved');
  await page.getByRole('button', { name: /Next Lesson \(2\/3\)/ }).click();
  await expect(page.getByRole('heading', { name: 'Our services', exact: true })).toBeVisible();
});
