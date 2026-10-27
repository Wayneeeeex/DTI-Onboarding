import test from 'node:test';
import assert from 'node:assert/strict';
import { greetingForTime, requirementStatusLabel, selectNextStep, upcomingMeetings } from '../../src/lib/employeeJourney.js';

const now = new Date(2026, 9, 27, 14, 0);
const module = { id: 'module-1', title: 'Welcome guide', status: 'in-progress', type: 'TEXT_CONTENT' };
const requirement = { id: 'document-1', title: 'Identity document', type: 'DOCUMENT_UPLOAD', status: 'NOT_STARTED' };
const phase = requirements => ({ id: 'phase-1', order: 1, isCurrent: true, requirements, criteria: [] });

test('greetings follow the local time of day', () => {
  for (const [hour, greeting] of [[0, 'Good morning'], [11, 'Good morning'], [12, 'Good afternoon'], [17, 'Good afternoon'], [18, 'Good evening'], [23, 'Good evening']]) {
    assert.equal(greetingForTime(new Date(2026, 9, 27, hour)), greeting);
  }
});

test('checklist statuses use employee-facing wording', () => {
  assert.equal(requirementStatusLabel('PENDING'), 'Awaiting review');
  assert.equal(requirementStatusLabel('REJECTED_NEEDS_REVISION'), 'Changes requested');
  assert.equal(requirementStatusLabel('APPROVED'), 'Approved');
  assert.equal(requirementStatusLabel('NOT_STARTED'), 'Not submitted');
  assert.equal(requirementStatusLabel('NOT_STARTED', 'MODULE_COMPLETION'), 'Not completed');
});

test('requested document changes take priority and point to the exact requirement', () => {
  const next = selectNextStep({ now, modules: [module], checklist: [phase([{ ...requirement, status: 'REJECTED_NEEDS_REVISION', feedback: 'Please upload a clearer copy.' }])] });
  assert.equal(next.kind, 'revision');
  assert.equal(next.target, 'checklist');
  assert.equal(next.requirementId, 'document-1');
  assert.equal(next.description, 'Please upload a clearer copy.');
});

test('unfinished learning is recommended before new work', () => {
  const next = selectNextStep({ now, modules: [module], checklist: [phase([requirement])] });
  assert.equal(next.moduleId, 'module-1');
  assert.equal(next.label, 'Continue learning');
});

test('quiz guidance does not promise to restore unsaved assessment answers', () => {
  const next = selectNextStep({ now, modules: [{ ...module, type: 'QUIZ' }] });
  assert.equal(next.label, 'Open quiz');
});

test('future phase and scheduled modules are not recommended', () => {
  const future = { id: 'phase-2', order: 2, requirements: [{ moduleId: 'module-1', type: 'MODULE_COMPLETION' }], criteria: [] };
  const checklist = [phase([requirement]), future];
  assert.equal(selectNextStep({ now, modules: [module], checklist }).requirementId, requirement.id);
  assert.equal(selectNextStep({ now, modules: [{ ...module, openAt: '2026-10-28 09:00:00' }] }).target, 'checklist');
  assert.equal(selectNextStep({ now, modules: [{ ...module, status: 'locked' }] }).target, 'checklist');
});

test('pending review is not presented as a request to reupload', () => {
  const next = selectNextStep({ now, checklist: [phase([{ ...requirement, status: 'PENDING' }])] });
  assert.equal(next.kind, 'waiting');
  assert.equal(next.label, 'View submissions');
  assert.match(next.title, /awaiting review/);
});

test('rescheduled future meetings remain upcoming, while old, missed and completed records do not', () => {
  const meetings = [
    { id: 'old', status: 'SCHEDULED', scheduledAt: '2026-10-26 09:00:00' },
    { id: 'rescheduled', status: 'POSTPONED', scheduledAt: '2026-10-28 09:00:00' },
    { id: 'missed', status: 'MISSED', scheduledAt: '2026-10-28 08:00:00' },
    { id: 'done', status: 'COMPLETED', completedAt: '2026-10-27 09:00:00', scheduledAt: '2026-10-29 09:00:00' },
    { id: 'later', status: 'SCHEDULED', scheduledAt: '2026-10-29 10:00:00' }
  ];
  assert.deepEqual(upcomingMeetings(meetings, now).map(meeting => meeting.id), ['rescheduled', 'later']);
});

test('empty, team-confirmed and completed journeys have honest next-step messages', () => {
  assert.equal(selectNextStep({ now }).title, 'Your next step will appear here');
  const waiting = phase([]);
  waiting.criteria = [{ type: 'MILESTONE_COMPLETED', isMet: false }];
  assert.equal(selectNextStep({ now, checklist: [waiting] }).kind, 'checklist');
  assert.equal(selectNextStep({ now, modules: [{ ...module, status: 'completed' }] }).kind, 'complete');
});
