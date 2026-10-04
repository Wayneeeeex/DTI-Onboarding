import { TestSuite, assert, assertEqual } from './runner.js';
import { apiRequest } from './test-client.js';

export const requirementsSuite = new TestSuite('Requirements & Supervisor Review Workflow');

let employeeToken = '';
let supervisorToken = '';
let adminToken = '';
let employeeUser = null;
let currentSubmissionId = '';

requirementsSuite.beforeAll(async () => {
  const empRes = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'employee@dev.local', password: 'devpassword123' }
  });
  employeeToken = empRes.body.token;
  employeeUser = empRes.body.user;

  const supRes = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'supervisor@dev.local', password: 'devpassword123' }
  });
  supervisorToken = supRes.body.token;

  const adminRes = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@dev.local', password: 'devpassword123' }
  });
  adminToken = adminRes.body.token;
});

requirementsSuite.test('Employee: Upload requirement file evidence (req-01)', async () => {
  const dummyBase64 = Buffer.from('Automated QA Evidence Content - 201 File').toString('base64');
  const res = await apiRequest('/api/me/requirements/req-01/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${employeeToken}` },
    body: {
      fileName: 'test_evidence.pdf',
      fileData: `data:application/pdf;base64,${dummyBase64}`
    }
  });

  assertEqual(res.status, 200, 'Upload requirement file should return 200');
  assert(res.body.submission, 'Should return created/updated submission');
  assertEqual(res.body.submission.status, 'PENDING');
  currentSubmissionId = res.body.submission.id;
});

requirementsSuite.test('Supervisor: View supervisee checklist and verify pending submission', async () => {
  const res = await apiRequest(`/api/supervisor/supervisees/${employeeUser.id}/checklist`, {
    headers: { Authorization: `Bearer ${supervisorToken}` }
  });

  assertEqual(res.status, 200, 'Fetch supervisee checklist should return 200');
  assert(Array.isArray(res.body.checklist), 'Checklist should be an array');
  const phase1 = res.body.checklist.find(p => p.id === 'phs-01');
  assert(phase1, 'Phase 1 should be present');
  const req1 = phase1.requirements.find(r => r.id === 'req-01');
  assert(req1, 'Requirement req-01 should be present');
  assertEqual(req1.status, 'PENDING', 'Requirement status should be PENDING');
});

requirementsSuite.test('Supervisor: Cannot review submission (403 Forbidden - Admin only)', async () => {
  const res = await apiRequest(`/api/supervisor/submissions/${currentSubmissionId}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${supervisorToken}` },
    body: {
      status: 'REJECTED_NEEDS_REVISION',
      feedback: 'Supervisor attempt.'
    }
  });

  assertEqual(res.status, 403, 'Supervisor should be forbidden from deciding approvals');
});

requirementsSuite.test('Admin: Reject submission with revision feedback', async () => {
  const res = await apiRequest(`/api/admin/submissions/${currentSubmissionId}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      status: 'REJECTED_NEEDS_REVISION',
      feedback: 'Please provide clearer scan of the document.'
    }
  });

  assertEqual(res.status, 200, 'Admin review submission should return 200');
  assertEqual(res.body.submission.status, 'REJECTED_NEEDS_REVISION');
  assertEqual(res.body.submission.feedback, 'Please provide clearer scan of the document.');
});

requirementsSuite.test('Employee: Resubmit requirement with updated file', async () => {
  const dummyBase64 = Buffer.from('Updated High Quality QA Evidence').toString('base64');
  const res = await apiRequest('/api/me/requirements/req-01/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${employeeToken}` },
    body: {
      fileName: 'test_evidence_v2.pdf',
      fileData: `data:application/pdf;base64,${dummyBase64}`
    }
  });

  assertEqual(res.status, 200, 'Re-upload requirement should return 200');
  assertEqual(res.body.submission.status, 'PENDING');
  assertEqual(res.body.submission.feedback, null, 'Feedback should be cleared on new submission');
});

requirementsSuite.test('Admin: Approve submission', async () => {
  const res = await apiRequest(`/api/admin/submissions/${currentSubmissionId}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      status: 'APPROVED',
      feedback: 'All documents verified successfully.'
    }
  });

  assertEqual(res.status, 200, 'Approve submission should return 200');
  assertEqual(res.body.submission.status, 'APPROVED');
});
