// Use the DTI office calendar consistently, even when Docker runs in UTC.
const officeYear = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', year: 'numeric' });

export function currentMeetingYear(now = new Date()) {
  return Number(officeYear.format(now));
}

export function meetingDateError(value, now = new Date()) {
  if (typeof value !== 'string' || !value.trim()) return 'A valid meeting date and time is required.';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'A valid meeting date and time is required.';
  const year = currentMeetingYear(now);
  if (currentMeetingYear(date) !== year) return `Meetings can only be scheduled within ${year}. Previous and future years are not allowed.`;
  return null;
}
