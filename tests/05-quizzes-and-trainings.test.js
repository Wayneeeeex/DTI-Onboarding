import { TestSuite, assert, assertEqual } from './runner.js';
import { apiRequest } from './test-client.js';

export const trainingsAndQaSuite = new TestSuite('Trainings, Peer Partner & QA Helpers');

let token = '';

trainingsAndQaSuite.beforeAll(async () => {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'employee@dev.local', password: 'devpassword123' }
  });
  token = res.body.token;
});

trainingsAndQaSuite.test('Training: Employee requests a new training course', async () => {
  const res = await apiRequest('/api/me/trainings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: { title: 'Advanced React & Node Architecture' }
  });

  assertEqual(res.status, 201, 'Request training should return 201');
  assert(res.body.training, 'Should return created training record');
  assertEqual(res.body.training.title, 'Advanced React & Node Architecture');
  assertEqual(res.body.training.status, 'REQUESTED');
});

trainingsAndQaSuite.test('Training: Fetch all requested trainings', async () => {
  const res = await apiRequest('/api/me/trainings', {
    headers: { Authorization: `Bearer ${token}` }
  });

  assertEqual(res.status, 200, 'Fetch trainings should return 200');
  assert(Array.isArray(res.body.trainings), 'trainings should be an array');
  assert(res.body.trainings.some(t => t.title === 'Advanced React & Node Architecture'));
});

trainingsAndQaSuite.test('Peer Partner: Fetch assigned peer partner (null or user object)', async () => {
  const res = await apiRequest('/api/me/peer-partner', {
    headers: { Authorization: `Bearer ${token}` }
  });

  assertEqual(res.status, 200, 'Fetch peer partner should return 200');
});

trainingsAndQaSuite.test('QA Security: Employees cannot complete phases through QA helpers', async () => {
  const res = await apiRequest('/api/me/qa/complete-phase', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: { phaseName: 'INTRODUCTION' }
  });

  assertEqual(res.status, 403, 'Employees must not be allowed to fabricate completed phases');
});

trainingsAndQaSuite.test('QA Security: Employees cannot reset onboarding through QA helpers', async () => {
  const res = await apiRequest('/api/me/qa/reset', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });

  assertEqual(res.status, 403, 'Employees must not be allowed to reset onboarding through QA tools');
});
