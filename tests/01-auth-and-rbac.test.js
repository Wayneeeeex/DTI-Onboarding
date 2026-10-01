import { TestSuite, assert, assertEqual } from './runner.js';
import { apiRequest } from './test-client.js';

export const authSuite = new TestSuite('Auth & RBAC Security Verification');

let adminToken = '';
let supervisorToken = '';
let employeeToken = '';

authSuite.test('Health Check: GET /api/health returns 200 OK', async () => {
  const res = await apiRequest('/api/health');
  assertEqual(res.status, 200, 'Health endpoint should return 200');
  assertEqual(res.body.status, 'ok', 'Health status should be ok');
});

authSuite.test('Auth: Reject invalid login credentials with 401', async () => {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'nonexistent@dev.local', password: 'wrongpassword' }
  });
  assertEqual(res.status, 401, 'Invalid login should return 401');
});

authSuite.test('Auth: Login as Employee (employee@dev.local)', async () => {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'employee@dev.local', password: 'devpassword123' }
  });
  assertEqual(res.status, 200, 'Valid employee login should return 200');
  assert(res.body.token, 'Should return JWT token');
  assertEqual(res.body.user.role, 'EMPLOYEE', 'User role should be EMPLOYEE');
  employeeToken = res.body.token;
});

authSuite.test('Auth: Login as Supervisor (supervisor@dev.local)', async () => {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'supervisor@dev.local', password: 'devpassword123' }
  });
  assertEqual(res.status, 200, 'Valid supervisor login should return 200');
  assert(res.body.token, 'Should return JWT token');
  assertEqual(res.body.user.role, 'SUPERVISOR', 'User role should be SUPERVISOR');
  supervisorToken = res.body.token;
});

authSuite.test('Auth: Login as Admin (admin@dev.local)', async () => {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@dev.local', password: 'devpassword123' }
  });
  assertEqual(res.status, 200, 'Valid admin login should return 200');
  assert(res.body.token, 'Should return JWT token');
  assertEqual(res.body.user.role, 'ADMIN', 'User role should be ADMIN');
  adminToken = res.body.token;
});

authSuite.test('Security Guard: Missing token returns 401 "Unauthorized: No token provided"', async () => {
  const resCalendar = await apiRequest('/api/me/calendar-events');
  assertEqual(resCalendar.status, 401, 'Calendar events without token should return 401');
  assertEqual(resCalendar.body.error, 'Unauthorized: No token provided');

  const resChecklist = await apiRequest('/api/me/checklist');
  assertEqual(resChecklist.status, 401, 'Checklist without token should return 401');
  assertEqual(resChecklist.body.error, 'Unauthorized: No token provided');
});

authSuite.test('RBAC: Employee cannot access Admin endpoints (403 Forbidden)', async () => {
  const res = await apiRequest('/api/admin/users', {
    headers: { Authorization: `Bearer ${employeeToken}` }
  });
  assertEqual(res.status, 403, 'Employee accessing admin endpoint must be 403 Forbidden');
});

authSuite.test('RBAC: Employee cannot access Supervisor review endpoint (403 Forbidden)', async () => {
  const res = await apiRequest('/api/supervisor/submissions/pending', {
    headers: { Authorization: `Bearer ${employeeToken}` }
  });
  assertEqual(res.status, 403, 'Employee accessing supervisor review queue must be 403 Forbidden');
});

authSuite.test('RBAC: Admin can access Admin endpoints (200 OK)', async () => {
  const res = await apiRequest('/api/admin/users', {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertEqual(res.status, 200, 'Admin accessing admin users must return 200');
  assert(Array.isArray(res.body.users), 'Admin users should return array');
});

authSuite.test('RBAC: Supervisor can access Supervisor endpoints (200 OK)', async () => {
  const res = await apiRequest('/api/supervisor/supervisees', {
    headers: { Authorization: `Bearer ${supervisorToken}` }
  });
  assertEqual(res.status, 200, 'Supervisor accessing supervisees list must return 200');
});
