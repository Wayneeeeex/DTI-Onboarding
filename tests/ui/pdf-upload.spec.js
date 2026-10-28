import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    if (new URL(route.request().url()).pathname === '/api/admin/user-imports/config') {
      return route.fulfill({ json: { available: true, maxBytes: 10485760, maxPages: 10 } });
    }
    return route.fulfill({ status: 500, json: { error: 'Unexpected test request' } });
  });
});

for (const theme of ['light', 'dark']) {
  test(`${theme} upload supports keyboard selection, removal and choosing the same PDF again`, async ({ page }, testInfo) => {
    await page.addInitScript(value => localStorage.setItem('dti_theme', value), theme);
    await page.goto('/tests/ui/fixture.html?case=pdf-upload');
    const dialog = page.getByRole('dialog', { name: 'Import one employee from PDF' });
    const picker = dialog.getByRole('button', { name: /Choose an employee PDF/ });
    const scan = dialog.getByRole('button', { name: 'Scan PDF', exact: true });
    await expect(picker).toBeEnabled();
    await expect(scan).toBeDisabled();
    await dialog.screenshot({ path: testInfo.outputPath(`pdf-upload-${theme}-empty.png`) });
    await picker.focus();
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Enter');
    const pdf = { name: 'Employee onboarding details.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mock document') };
    await (await chooser).setFiles(pdf);
    await expect(scan).toBeEnabled();
    await expect(dialog.getByRole('link', { name: /Open original PDF/ })).toHaveAttribute('href', /^blob:/);
    await dialog.screenshot({ path: testInfo.outputPath(`pdf-upload-${theme}-selected.png`) });
    await dialog.getByRole('button', { name: 'Remove file' }).click();
    await expect(picker).toBeFocused();
    await expect(scan).toBeDisabled();
    await dialog.locator('input[type=file]').setInputFiles(pdf);
    await expect(scan).toBeEnabled();
    await expect(dialog.getByRole('button', { name: /Employee onboarding details.pdf/ })).toBeVisible();
  });
}

test('invalid PDFs cannot scan and scanning locks file changes until an error allows retry', async ({ page }) => {
  let release;
  let scans = 0;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/admin/user-imports/preview?ocr=auto', async route => {
    scans++;
    await gate;
    return route.fulfill({ status: 500, json: { error: 'Scanning unavailable. Please retry.' } });
  });
  await page.goto('/tests/ui/fixture.html?case=pdf-upload');
  const input = page.locator('input[type=file]');
  const scan = page.getByRole('button', { name: 'Scan PDF', exact: true });
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('text') });
  await expect(page.getByRole('alert')).toContainText('Choose one PDF');
  await expect(scan).toBeDisabled();
  await input.setInputFiles({ name: 'oversized.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10485761) });
  await expect(page.getByRole('alert')).toContainText('exceeds');
  expect(scans).toBe(0);
  await input.setInputFiles({ name: 'employee.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 mock') });
  await scan.click();
  await expect(page.getByRole('button', { name: 'Remove file' })).toBeDisabled();
  await expect(page.getByRole('button', { name: /employee.pdf/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Cancel scan' })).toBeEnabled();
  release();
  await expect(page.getByRole('alert')).toContainText('Scanning unavailable');
  await expect(scan).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Remove file' })).toBeEnabled();
});

test('disabled upload caps accept PDFs larger than the former 10 MiB limit', async ({ page }) => {
  await page.route('**/api/admin/user-imports/config', route => route.fulfill({
    json: { available: true, maxBytes: 0, maxPages: 0 }
  }));
  await page.goto('/tests/ui/fixture.html?case=pdf-upload');
  await expect(page.getByText(/No file-size cap/)).toBeVisible();
  await expect(page.getByText(/No page-count cap/)).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({
    name: 'large-employee.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10485761)
  });
  await expect(page.getByRole('button', { name: 'Scan PDF', exact: true })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
