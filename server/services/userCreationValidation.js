import { queryOne } from '../utils/db.js';
import { isValidDtiEmail, isValidEmployeeId, emailFormatMessage } from '../../shared/userIdentityPolicy.js';
const ACCOUNT_ROLES = new Set(['EMPLOYEE', 'SUPERVISOR', 'ADMIN']);

export class UserCreationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'UserCreationError';
    this.status = status;
  }
}

function textField(value, label, required = false) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new UserCreationError(`${label} must be text.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new UserCreationError(`${label} is required.`);
  let length = 0;
  for (const character of trimmed) {
    if (++length > 191) throw new UserCreationError(`${label} must not exceed 191 characters.`);
  }
  if (/\p{Cc}/u.test(trimmed)) throw new UserCreationError(`${label} contains invalid control characters.`);
  return trimmed;
}

function officialStartDate(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw new UserCreationError('Official start date must be a valid date.');
  const raw = value.trim();
  if (!raw) return null;
  if (raw.length > 40) throw new UserCreationError('Official start date must be a valid date.');
  const parts = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/);
  if (!parts) throw new UserCreationError('Official start date must be a valid date in YYYY-MM-DD format.');
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  // Preserve date-only values as local midnight, matching the existing form.
  const calendarDate = new Date(year, month - 1, day);
  if (year < 1000 || calendarDate.getFullYear() !== year || calendarDate.getMonth() !== month - 1 || calendarDate.getDate() !== day) {
    throw new UserCreationError('Official start date must be a valid calendar date.');
  }
  const parsed = raw.length === 10 ? calendarDate : new Date(raw);
  if (isNaN(parsed.getTime()) || parsed.getFullYear() < 1000 || parsed.getFullYear() > 9999) {
    throw new UserCreationError('Official start date must be a valid date.');
  }
  return parsed;
}

export function validateUserIdentity(input) {
  const fullName = textField(input.fullName, 'Full name', true);
  const email = textField(input.email, 'Email', true);
  const employeeId = textField(input.employeeId, 'Employee ID', true);
  if (!isValidDtiEmail(email, fullName)) throw new UserCreationError(emailFormatMessage(fullName));
  if (!isValidEmployeeId(employeeId)) throw new UserCreationError('Employee ID must use XI- followed by digits (e.g. XI-0001).');
  return { fullName, email, employeeId };
}

// Used at final confirmation, not to guess or fill missing OCR fields. Never
// return this object to the client: it includes the temporary password.
export function validateNewUserDetails(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new UserCreationError('Provide details for one user account.');
  }
  const { fullName, email, employeeId } = validateUserIdentity(input);
  const role = textField(input.role, 'Role') || 'EMPLOYEE';
  const division = textField(input.division, 'Division') || null;
  const supervisorId = textField(input.supervisorId, 'Supervisor ID') || null;
  if (!ACCOUNT_ROLES.has(role)) throw new UserCreationError('Role must be EMPLOYEE, SUPERVISOR, or ADMIN.');
  if (role === 'EMPLOYEE' && !division) {
    throw new UserCreationError('Division is required when creating an employee.');
  }
  const password = input.password === undefined || input.password === null || input.password === ''
    ? employeeId : input.password;
  if (typeof password !== 'string' || password.length > 72 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new UserCreationError('Temporary password must be text and must not exceed 72 UTF-8 bytes.');
  }
  return { fullName, email, employeeId, role, division, supervisorId, password, startDate: officialStartDate(input.startDate) };
}

// Preview callers can reuse these checks. Confirmation must still call the
// creation service; the database's unique indexes are the final race safeguard.
export async function checkNewUserAvailability({ employeeId, email, supervisorId }, findOne = queryOne) {
  if (await findOne('SELECT id FROM `User` WHERE employeeId = ?', [employeeId])) {
    throw new UserCreationError('Employee ID already in use.');
  }
  if (await findOne('SELECT id FROM `User` WHERE email = ?', [email])) {
    throw new UserCreationError('Email already registered.');
  }
  if (supervisorId && !await findOne('SELECT id FROM `User` WHERE id = ?', [supervisorId])) {
    throw new UserCreationError('The selected supervisor no longer exists.');
  }
}

export function userCreationDatabaseError(error) {
  if (error.code === 'ER_DUP_ENTRY') {
    const message = error.sqlMessage || error.message || '';
    if (message.includes('User_employeeId_key')) return new UserCreationError('Employee ID already in use.');
    if (message.includes('User_email_key')) return new UserCreationError('Email already registered.');
  }
  return error;
}
