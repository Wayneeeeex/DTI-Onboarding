import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessFile, ownsUpload } from '../../server/services/fileAccess.js';
import { signLocalFile, verifyLocalFile, protectRequirementDownloads } from '../../server/services/localFileLinks.js';

const employee = { userId: 'employee-1', role: 'EMPLOYEE' };
const filePath = 'requirements/employee-2/requirement-1/document.pdf';
const localPath = '/uploads/requirements/employee-2_requirement-1_123_document.pdf';
const noDatabase = { query: async () => { throw new Error('Unexpected database query'); } };

test('employees can read their own uploads but cannot read another employee upload', async () => {
  for (const path of [filePath, localPath, 'onboarding/employee-2/module-1/file.pdf']) {
    assert.equal(await canAccessFile(path, employee, noDatabase), false);
    assert.equal(await canAccessFile(path, { ...employee, userId: 'employee-2' }, noDatabase), true);
  }
});

test('supervisors can read only assigned employee uploads', async () => {
  const supervisor = { userId: 'supervisor-1', role: 'SUPERVISOR' };
  const assigned = { query: async (sql, values) => {
    assert.deepEqual(values, ['supervisor-1']);
    assert.match(sql, /supervisorId = \?/);
    return [{ id: 'employee-2' }];
  } };
  for (const path of [filePath, localPath]) {
    assert.equal(await canAccessFile(path, supervisor, assigned), true);
    assert.equal(await canAccessFile(path, supervisor, { query: async () => [] }), false);
  }
});

test('admins can review uploads and employees retain shared training material access', async () => {
  assert.equal(await canAccessFile(filePath, { ...employee, role: 'ADMIN' }, noDatabase), true);
  assert.equal(await canAccessFile('admin-modules/training.pdf', employee, noDatabase), true);
});

test('legacy kit files require an assignment to the viewer or their supervisee', async () => {
  const assignedKit = { query: async () => [{ id: 'employee-2', supervisorId: 'supervisor-1' }] };
  assert.equal(await canAccessFile('kits/legacy.pdf', employee, assignedKit), false);
  assert.equal(await canAccessFile('kits/legacy.pdf', { ...employee, userId: 'employee-2' }, assignedKit), true);
  assert.equal(await canAccessFile('kits/legacy.pdf', { userId: 'supervisor-1', role: 'SUPERVISOR' }, assignedKit), true);
});

test('submission file paths must belong to the user and the requested requirement', () => {
  assert.equal(ownsUpload(filePath, 'employee-2', 'requirement-1'), true);
  assert.equal(ownsUpload(filePath, 'employee-1', 'requirement-1'), false);
  assert.equal(ownsUpload(filePath, 'employee-2', 'requirement-2'), false);
  assert.equal(ownsUpload(localPath, 'employee-2', 'requirement-1'), true);
  for (const unsafe of ['../other.pdf', '%2e%2e/other.pdf', 'folder\\other.pdf', 'folder//other.pdf']) {
    assert.equal(ownsUpload(`requirements/employee-2/requirement-1/${unsafe}`, 'employee-2'), false);
  }
});

test('local links are bound to the file, expire, and cannot be forged', () => {
  const originalSecret = process.env.JWT_ACCESS_SECRET;
  process.env.JWT_ACCESS_SECRET = 'regression-test-secret';
  try {
    const url = new URL(signLocalFile(localPath), 'http://test.local');
    const expires = url.searchParams.get('expires');
    const signature = url.searchParams.get('signature');
    assert.equal(verifyLocalFile(localPath, expires, signature), true);
    assert.equal(verifyLocalFile('/uploads/requirements/another.pdf', expires, signature), false);
    assert.equal(verifyLocalFile(localPath, '1', signature), false);
    assert.equal(verifyLocalFile(localPath, expires, '0'.repeat(64)), false);

    let passed = false;
    protectRequirementDownloads({ path: url.pathname.slice('/uploads'.length), query: { expires, signature } },
      { setHeader() {} }, () => { passed = true; });
    assert.equal(passed, true);
  } finally {
    if (originalSecret === undefined) delete process.env.JWT_ACCESS_SECRET;
    else process.env.JWT_ACCESS_SECRET = originalSecret;
  }
});

test('static upload protection denies raw links and traversal aliases', () => {
  for (const path of ['/requirements/secret.pdf', '//requirements/secret.pdf', '/folder/../requirements/secret.pdf',
    '/%72equirements/secret.pdf', '/requirements%5csecret.pdf', '/%252e%252e/requirements/secret.pdf']) {
    let status;
    let passed = false;
    protectRequirementDownloads({ path, query: {} }, {
      status(value) { status = value; return this; }, json() {}
    }, () => { passed = true; });
    assert.equal(passed, false, path);
    assert.ok(status === 400 || status === 403, path);
  }
});
