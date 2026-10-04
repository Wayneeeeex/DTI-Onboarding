import { TestSuite, assert, assertEqual } from './runner.js';
import { apiRequest } from './test-client.js';

export const employeeSuite = new TestSuite('Employee Onboarding Journey Verification');

let token = '';
let createdEventId = '';

employeeSuite.beforeAll(async () => {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email: 'employee@dev.local', password: 'devpassword123' }
  });
  token = res.body.token;
});

employeeSuite.test('Checklist: Fetch employee checklist and verify structure', async () => {
  const res = await apiRequest('/api/me/checklist', {
    headers: { Authorization: `Bearer ${token}` }
  });
  assertEqual(res.status, 200, 'Checklist fetch should be 200');
  assert(res.body.employee, 'Should return employee details');
  assert(Array.isArray(res.body.checklist), 'Checklist should be an array of phases');
  assert(res.body.checklist.length > 0, 'Checklist should contain phases');
});

employeeSuite.test('Onboarding Kit: Fetch employee kit files', async () => {
  const res = await apiRequest('/api/me/onboarding-kit', {
    headers: { Authorization: `Bearer ${token}` }
  });
  assertEqual(res.status, 200, 'Onboarding kit fetch should return 200');
  assert(Array.isArray(res.body.kitFiles), 'kitFiles should be an array');
});

employeeSuite.test('Calendar: Create personal event with reminder', async () => {
  const eventPayload = {
    title: 'QA Automated Test Event',
    notes: 'Testing event creation with automated QA suite',
    eventDate: '2026-10-15',
    isImportant: true,
    reminderAt: '2026-10-15T09:00:00'
  };

  const res = await apiRequest('/api/me/calendar-events', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: eventPayload
  });

  assertEqual(res.status, 201, 'Create calendar event should return 201');
  assert(res.body.event, 'Should return created event');
  assert(res.body.event.id, 'Event must have generated ID');
  assertEqual(res.body.event.title, eventPayload.title);
  createdEventId = res.body.event.id;
});

employeeSuite.test('Calendar: Fetch all calendar events and confirm created event exists', async () => {
  const res = await apiRequest('/api/me/calendar-events', {
    headers: { Authorization: `Bearer ${token}` }
  });
  assertEqual(res.status, 200, 'Get calendar events should return 200');
  assert(Array.isArray(res.body.events), 'events should be an array');
  const found = res.body.events.find(e => e.id === createdEventId);
  assert(found, 'Created event should be in returned events list');
});

employeeSuite.test('Journal: Submit a reflective journal entry', async () => {
  const res = await apiRequest('/api/me/journal', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: {
      content: 'Today I completed automated onboarding test flows and verified all checklist criteria.',
      mood: 'CONFIDENT'
    }
  });
  assert([200, 201].includes(res.status), 'Submit journal should return 200 or 201');
});

employeeSuite.test('Journal: Fetch journals and verify recorded count', async () => {
  const res = await apiRequest('/api/me/journal', {
    headers: { Authorization: `Bearer ${token}` }
  });
  assertEqual(res.status, 200, 'Get journals should return 200');
  assert(Array.isArray(res.body.journals), 'journals should be an array');
  assert(res.body.journals.length >= 1, 'Should have at least 1 journal entry');
});

employeeSuite.test('Calendar: Delete personal event', async () => {
  const res = await apiRequest(`/api/me/calendar-events/${createdEventId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  assertEqual(res.status, 200, 'Delete calendar event should return 200');

  // Verify it is gone
  const verifyRes = await apiRequest('/api/me/calendar-events', {
    headers: { Authorization: `Bearer ${token}` }
  });
  const found = verifyRes.body.events.find(e => e.id === createdEventId);
  assert(!found, 'Deleted event should no longer exist in events list');
});
