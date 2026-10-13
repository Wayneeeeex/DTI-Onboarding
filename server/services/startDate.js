/**
 * Resolves an employee's official start date.
 *
 * Prefers `User.startDate` (the HR-owned value admins set via Users &
 * Assignments) and falls back to `OnboardingRecord.startDate` for accounts
 * created before migration 009 backfilled them.
 *
 * Returned as a plain 'YYYY-MM-DD' string on purpose: mysql2 returns
 * "YYYY-MM-DD HH:MM:SS" in server-local time (dateStrings: true), and passing
 * that to new Date() re-interprets it as UTC, shifting the day backwards for
 * users east of Greenwich. Formatting is left to the client.
 */
export function resolveStartDate(user, record) {
  return toDateOnly(user?.startDate) || toDateOnly(record?.startDate) || null;
}

function toDateOnly(value) {
  if (!value) return null;
  const raw = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : null;
}