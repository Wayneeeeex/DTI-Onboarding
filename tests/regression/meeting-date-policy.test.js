import test from 'node:test';
import assert from 'node:assert/strict';
import { currentMeetingYear, meetingDateError } from '../../shared/meetingDatePolicy.js';

const now = new Date('2026-10-28T04:00:00Z');
test('meetings accept only dates in the current office calendar year', () => {
  assert.equal(meetingDateError('2026-01-01T00:00:00+08:00', now), null);
  assert.equal(meetingDateError('2026-12-31T23:59:00+08:00', now), null);
  assert.match(meetingDateError('2025-12-31T23:59:00+08:00', now), /within 2026/);
  assert.match(meetingDateError('2027-01-01T00:00:00+08:00', now), /within 2026/);
});
test('meeting year boundaries follow the Philippine office rather than Docker UTC', () => {
  const newYear = new Date('2026-12-31T16:00:00Z');
  assert.equal(currentMeetingYear(newYear), 2027);
  assert.equal(meetingDateError('2026-12-31T16:00:00Z', newYear), null);
  assert.match(meetingDateError('2026-12-31T15:59:00Z', newYear), /within 2027/);
});
test('missing and invalid meeting dates are rejected', () => {
  for (const date of [undefined, null, '', 'invalid', 0, {}]) assert.match(meetingDateError(date, now), /valid meeting date/);
});
