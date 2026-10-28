const DTI_EMAIL = /^[A-Za-z0-9._%+-]+@dti\.gov\.ph$/;
const EMPLOYEE_ID = /^XI-\d+$/;

// Include every word entered in Full Name, including any middle name/suffix.
export function expectedDtiEmail(fullName) {
  if (typeof fullName !== 'string' || !fullName.trim()) return '';
  const local = fullName.trim().split(/\s+/u)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join('');
  return `${local}@dti.gov.ph`;
}

export function isValidDtiEmail(value, fullName) {
  return typeof value === 'string' && DTI_EMAIL.test(value.trim()) && value.trim() === expectedDtiEmail(fullName);
}

export function isValidEmployeeId(value) {
  return typeof value === 'string' && EMPLOYEE_ID.test(value.trim());
}

export function emailFormatMessage(fullName) {
  const expected = expectedDtiEmail(fullName);
  return expected ? `Email must be ${expected} (capitalize each name word and remove spaces).`
    : 'Enter the full name first. Email must use FullName@dti.gov.ph with each name word capitalized and no spaces.';
}
