import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSingleEmployee } from '../../server/services/pdfEmployeeExtraction.js';

const employee = 'Employee Name: Jane Doe\nEmail: jane.doe@dti.gov.ph\nEmployee ID: DTI-2026-0001';
const extract = (...texts) => extractSingleEmployee({
  pages: texts.map((text, index) => ({ text, pageNumber: index + 1, method: 'embedded' })),
  pageCount: texts.length, ocrUsed: false, warnings: []
});

test('repeated employee details across pages are not duplicate identities', () => {
  const preview = extract(employee, employee);
  assert.equal(preview.blocked, false);
  assert.equal(preview.fields.email, 'jane.doe@dti.gov.ph');
});

test('employee labels take priority over unrelated contacts and signatories', () => {
  const preview = extract(`Contact hr@dti.gov.ph\nReference DTI-2026-9999\n${employee}\nName: John Smith\nContact john.smith@dti.gov.ph`);
  assert.equal(preview.blocked, false);
  assert.deepEqual(preview.fields, { fullName: 'Jane Doe', email: 'jane.doe@dti.gov.ph', employeeId: 'DTI-2026-0001' });
});

test('labelled values on following lines are supported', () => {
  const preview = extract('Full Name:\nJane Doe\nEmail Address:\njane.doe@dti.gov.ph\nEmployee ID:\nDTI-2026-0001\nContact hr@dti.gov.ph');
  assert.equal(preview.blocked, false);
  assert.equal(preview.fields.email, 'jane.doe@dti.gov.ph');
});

test('genuinely conflicting labelled employees remain blocked', () => {
  const preview = extract(employee, employee.replaceAll('Jane Doe', 'John Smith').replaceAll('jane.doe', 'john.smith').replaceAll('0001', '0002'));
  assert.equal(preview.blocked, true);
  assert.equal(preview.warnings[0].code, 'MULTIPLE_IDENTITIES');
});

test('unlabelled conflicting emails are not silently assigned to an employee', () => {
  assert.equal(extract(`${employee.replace('Email: ', '')}\nhr@dti.gov.ph`).blocked, true);
});

// Synthetic CS Form 212 layout: numbered, colon-free labels, two columns,
// identity fields far apart and repeated (even empty) labels for relatives.
const pds = `CS Form No. 212
PERSONAL DATA SHEET
Revised 2026
I. PERSONAL INFORMATION
1. SURNAME                         Doe
                                         NAME EXTENSION (JR., SR)
2. FIRST NAME                      Jane
MIDDLE NAME                        Example
3.
DATE OF BIRTH                      01/01/2000
4. PLACE OF BIRTH
5. SEX AT BIRTH
6 CIVIL STATUS
7. HEIGHT (m)
8. WEIGHT (kg)
9. BLOOD TYPE
10. UMID ID NO.
11. PAG-IBIG ID NO.
12. PHILHEALTH NO.
13. PhilSys Card Number (PCN):
14. ID NO.                         20. MOBILE NO.
15 AGENCY EMPLOYEE NO.        DTI-2026-0001     21. E-MAIL ADDRESS (if any)       jane.doe@dti.gov.ph
II. FAMILY BACKGROUND
22. SPOUSE'S SURNAME          Smith
FIRST NAME                   John
MIDDLE NAME                  Other
24. FATHER'S SURNAME
FIRST NAME
MIDDLE NAME
25. MOTHER'S MAIDEN NAME
SURNAME
FIRST NAME
MIDDLE NAME
III. EDUCATIONAL BACKGROUND
NAME OF SCHOOL`;

test('PDS extracts the applicant rather than relatives from numbered form fields', () => {
  const preview = extract(pds);
  assert.equal(preview.blocked, false);
  assert.deepEqual(preview.fields, { fullName: 'Jane Example Doe', email: 'jane.doe@dti.gov.ph', employeeId: 'DTI-2026-0001' });
  assert.equal(preview.sources.fullName.pageNumber, 1);
  assert.equal(preview.sources.fullName.identitySection, undefined);
});

test('PDS ignores relatives and reference contacts on later pages', () => {
  const preview = extract(pds, 'CS Form No. 212\nVIII. OTHER INFORMATION\nName: John Smith\nEmail: john@dti.gov.ph\nEmployee ID: DTI-2026-9999');
  assert.equal(preview.blocked, false);
  assert.equal(preview.fields.fullName, 'Jane Example Doe');
});

test('PDS blank middle name is not filled from a subsequent label', () => {
  const preview = extract(pds.replace('MIDDLE NAME                        Example\n3.', 'MIDDLE NAME'));
  assert.equal(preview.blocked, false);
  assert.equal(preview.fields.fullName, 'Jane Doe');
});

test('PDS missing personal-information section cannot import a relative instead', () => {
  assert.equal(extract(pds.replace('I. PERSONAL INFORMATION', 'UNREADABLE SECTION')).blocked, true);
});

test('two distinct PDS applicants are still rejected', () => {
  const other = pds.replace('Jane', 'Janet').replaceAll('jane.doe', 'janet.doe').replace('DTI-2026-0001', 'DTI-2026-0002');
  assert.equal(extract(pds, other).blocked, true);
});
