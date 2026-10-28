// Deliberately conservative, label-based extraction. Never infer a name from
// an email address or offer a choice between several employee identities.
import { expectedDtiEmail, isValidDtiEmail, isValidEmployeeId, emailFormatMessage } from '../../shared/userIdentityPolicy.js';
// Bounded repetitions prevent long malformed PDF lines from monopolizing Node.
const EMAIL = /(?<![A-Z0-9._%+-])[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,189}\.[A-Z]{2,24}(?![A-Z0-9-])/giu;
const EMPLOYEE_ID = /\bXI\s*[-–—]\s*[A-Z0-9]{1,188}\b/giu;
const FULL_NAME_LABEL = /^(?:employee(?:'s)?\s+(?:full\s+)?name|full\s+name|name\s+of\s+(?:the\s+)?employee|name)(?:\s*[:：]\s*|\s*[-–—]\s+|$)(.*)$/iu;
const NAME_PART_LABEL = /^(first\s+name|given\s+name|middle\s+name|last\s+name|surname)(?:\s*[:：]\s*|\s*[-–—]\s+|$)(.*)$/iu;
const NEXT_LABEL = /\s+(?:e-?mail(?:\s+address)?|employee\s+(?:id|number)|id\s*(?:no\.?|number)|division|start\s+date)\s*[:：]/iu;
const PDS_EMPLOYEE_FIELD = /(?:^|\s)15[.)]?\s+AGENCY\s+EMPLOYEE\s+(?:NO\.?|NUMBER)\s*[:：]?\s*/iu;
const PDS_EMAIL_COLUMN = /\s+(?:21[.)]?\s*)?E-?MAIL\s+ADDRESS\b/iu;
const PDS_PERSONAL_SECTION = /^(?:I\s*[.．:]?\s+|1\s*[.．:]\s*)PERSONAL\s+INFORMATION\b/iu;
const PDS_OTHER_SECTION = /^(?:[IVX]+\s*[.．:]?\s+|\d+\s*[.．:]\s*)(?:FAMILY|EDUCATIONAL|CIVIL\s+SERVICE|WORK\s+EXPERIENCE|VOLUNTARY|LEARNING|OTHER|REFERENCES)\b/iu;
const PDS_NAME_PART = /^(?:\d+\s*[.)]?\s*)?(surname|first\s+name|middle\s+name)(?:\s*[:：]\s*|\s+|$)(.*)$/iu;
const PDS_FORM_LABEL = /\b(?:NAME|SURNAME|INFORMATION|EXTENSION|DATE\s+OF\s+BIRTH|PLACE\s+OF\s+BIRTH|CITIZENSHIP|SEX\s+AT\s+BIRTH|CIVIL\s+STATUS|HEIGHT|WEIGHT|BLOOD\s+TYPE)\b/iu;

function pdsNamePartValue(inline, nextLine = '') {
  if (inline.trim()) return inline.trim();
  // OCR sometimes places a field's value on the next line, but empty cells
  // must not consume another form label (e.g. MIDDLE NAME -> DATE OF BIRTH).
  return /^[\p{L}\p{M}][\p{L}\p{M}\s.,'’-]*$/u.test(nextLine) && !PDS_FORM_LABEL.test(nextLine) ? nextLine : '';
}

function addCandidate(map, value, source) {
  const key = value.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
  // Two different values are already enough to block; never accumulate a roster.
  if (!map.has(key) && map.size >= 2) return;
  if (!map.has(key)) map.set(key, { value, sources: [] });
  const candidate = map.get(key);
  if (candidate.sources.length < 50) candidate.sources.push(source);
}

function nameValue(value) {
  const cleaned = value.replace(/\s+/g, ' ').trim().split(NEXT_LABEL)[0].trim();
  if (cleaned.length > 191 || cleaned.split(/\s+/).length < 2) return null;
  return /^[\p{L}\p{M}][\p{L}\p{M}\s.,'’()-]*$/u.test(cleaned) ? cleaned : null;
}

function neighboringSources(candidates) {
  for (const anchor of candidates[0].sources) {
    const selected = [anchor];
    for (const candidate of candidates.slice(1)) {
      const matches = candidate.sources.filter(source => source.pageNumber === anchor.pageNumber);
      matches.sort((a, b) => Math.abs(a.line - anchor.line) - Math.abs(b.line - anchor.line));
      if (matches[0]) selected.push(matches[0]);
    }
    const sameSection = anchor.identitySection && selected.every(source => source.identitySection === anchor.identitySection);
    if (selected.length === candidates.length && (sameSection || Math.max(...selected.map(s => s.line)) - Math.min(...selected.map(s => s.line)) <= 12)) return selected;
  }
  return null;
}

export function extractSingleEmployee(document) {
  const names = new Map(), emails = new Map(), ids = new Map();
  const labelledNames = new Map(), labelledEmails = new Map(), labelledIds = new Map();
  const firstNames = new Map(), middleNames = new Map(), lastNames = new Map();
  const warnings = [];
  let roster = false;
  let oversizedLine = false;
  const isPds = document.pages.some(page => /\bPERSONAL\s+DATA\s+SHEET\b|\bCS\s+FORM\s+(?:NO\.?\s*)?212\b/iu.test(page.text));
  for (const page of document.pages) {
    const lines = page.text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    let identitySection = null;
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (isPds) {
        if (PDS_PERSONAL_SECTION.test(line)) {
          identitySection = `${page.pageNumber}:${index}`;
          continue;
        }
        if (PDS_OTHER_SECTION.test(line)) identitySection = null;
        // A PDS describes relatives, references and signatories too. Only its
        // personal-information section belongs to the prospective employee.
        if (!identitySection) continue;
      }
      if (line.length > 2048) { oversizedLine = true; continue; }
      const source = { pageNumber: page.pageNumber, method: page.method, line: index, snippet: line.slice(0, 240), ...(identitySection ? { identitySection } : {}) };
      if (/\b(?:employee\s+(?:list|roster)|list\s+of\s+employees|staff\s+(?:list|roster))\b/iu.test(line)) roster = true;
      for (const match of line.matchAll(EMAIL)) addCandidate(emails, match[0].toLowerCase(), source);
      if (isPds) {
        const field15 = line.match(PDS_EMPLOYEE_FIELD);
        if (field15) {
          // Field 14 and other government IDs must NEVER supply Employee ID.
          const cell = line.slice(field15.index + field15[0].length).split(PDS_EMAIL_COLUMN)[0].trim();
          const nextLine = lines[index + 1] || '';
          const value = cell || (/^XI\s*[-–—]\s*[A-Z0-9]{1,188}$/iu.test(nextLine) ? nextLine : '');
          for (const match of value.matchAll(EMPLOYEE_ID)) {
            const id = match[0].replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').toUpperCase();
            addCandidate(ids, id, source);
            addCandidate(labelledIds, id, source);
          }
        }
      } else {
        for (const match of line.matchAll(EMPLOYEE_ID)) {
          addCandidate(ids, match[0].replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').toUpperCase(), source);
        }
      }
      // Contact details in headers, footers and signatories are not necessarily
      // the employee's identity. Prefer explicit field labels over global matches.
      for (const [label, pattern, target, normalize] of [
        [/^(?:employee(?:'s)?\s+)?e-?mail(?:\s+address)?\s*[:：]/iu, EMAIL, labelledEmails, value => value.toLowerCase()],
        [/^(?:employee\s+(?:id|number)|id\s*(?:no\.?|number))\s*[:：]/iu, EMPLOYEE_ID, labelledIds, value => value.replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').toUpperCase()]
      ]) {
        if (isPds && target === labelledIds) continue;
        const field = line.match(label);
        if (field) {
          const value = line.slice(field[0].length).trim() || lines[index + 1] || '';
          for (const match of value.matchAll(pattern)) addCandidate(target, normalize(match[0]), source);
        }
      }
      const full = line.match(FULL_NAME_LABEL);
      if (full) {
        const value = nameValue(full[1].trim() || lines[index + 1] || '');
        if (value) {
          addCandidate(names, value, source);
          if (/^(?:employee|full\s+name|name\s+of)/iu.test(line)) addCandidate(labelledNames, value, source);
        }
      }
      const part = line.match(isPds ? PDS_NAME_PART : NAME_PART_LABEL);
      if (part) {
        // Layout text may put the name-extension column on the same line.
        // Never consume the following form label as an empty field's value.
        const rawValue = isPds
          ? pdsNamePartValue(part[2], lines[index + 1])
          : part[2].trim() || lines[index + 1] || '';
        const value = rawValue.split(/\s+NAME\s+EXTENSION\b/iu)[0].replace(/\s+/g, ' ').trim().split(NEXT_LABEL)[0].trim();
        if (value.length <= 191 && /^[\p{L}\p{M}][\p{L}\p{M}\s.,'’-]*$/u.test(value)) {
          const target = /^(?:first|given)/i.test(part[1]) ? firstNames : /^middle/i.test(part[1]) ? middleNames : lastNames;
          addCandidate(target, value, source);
        }
      }
    }
  }
  // Retain all occurrences of the chosen values for proximity checks, including
  // repeated details on subsequent pages. Repetition is not a second identity.
  for (const [all, labelled] of [[names, labelledNames], [emails, labelledEmails], [ids, labelledIds]]) {
    if (labelled.size) {
      const selected = [...labelled.entries()].map(([key, candidate]) => [key, all.get(key) || candidate]);
      all.clear();
      for (const [key, candidate] of selected) all.set(key, candidate);
    }
  }
  let combinedNameParts = false;
  if (firstNames.size === 1 && lastNames.size === 1 && middleNames.size <= 1) {
    const pieces = [firstNames.values().next().value, ...(middleNames.size ? [middleNames.values().next().value] : []), lastNames.values().next().value];
    const sources = neighboringSources(pieces);
    if (sources && ((sources[0].identitySection && sources.every(source => source.identitySection === sources[0].identitySection)) || Math.max(...sources.map(s => s.line)) - Math.min(...sources.map(s => s.line)) <= 4)) {
      const value = nameValue(pieces.map(part => part.value).join(' '));
      if (value) {
        combinedNameParts = true;
        addCandidate(names, value, { ...sources[0], snippet: pieces.map(part => part.value).join(' ') });
      }
    }
  }
  const ambiguousParts = (firstNames.size || middleNames.size || lastNames.size) && !combinedNameParts;
  const conflicting = roster || ambiguousParts || [names, emails, ids, firstNames, middleNames, lastNames].some(map => map.size > 1);
  const fields = { fullName: '', email: '', employeeId: '' };
  const sources = {};
  const candidates = [['fullName', names], ['email', emails], ['employeeId', ids]]
    .filter(([, map]) => map.size === 1).map(([field, map]) => ({ field, ...map.values().next().value }));
  const matchingSources = candidates.length >= 2 ? neighboringSources(candidates) : null;
  const blocked = conflicting || oversizedLine || !matchingSources;
  if (blocked) {
    warnings.push({ code: conflicting ? 'MULTIPLE_IDENTITIES' : 'INSUFFICIENT_EVIDENCE', message: conflicting
      ? 'Multiple or conflicting identities were found. Use a PDF for one employee only; this document cannot create an account.'
      : 'The details could not be associated confidently with one employee. Use a clearer, labelled single-employee PDF or create the account manually.' });
  } else {
    candidates.forEach((candidate, index) => {
      fields[candidate.field] = candidate.value;
      const { line, identitySection, ...evidence } = matchingSources[index];
      sources[candidate.field] = evidence;
    });
    if (!fields.fullName) warnings.push({ code: 'NAME_MISSING', message: 'A labelled full name was not found. Enter it manually after checking the PDF.' });
    const expectedEmail = expectedDtiEmail(fields.fullName);
    // Only capitalization changes are automatic; never invent a different mailbox.
    if (expectedEmail && fields.email.toLowerCase() === expectedEmail.toLowerCase()) fields.email = expectedEmail;
    if (!isValidDtiEmail(fields.email, fields.fullName)) warnings.push({ code: 'EMAIL_REVIEW', message: emailFormatMessage(fields.fullName) });
    if (!isValidEmployeeId(fields.employeeId)) warnings.push({ code: 'ID_REVIEW', message: isPds
      ? 'Enter or correct the Employee ID from PDS field 15 (Agency Employee No.), using XI-number (e.g. XI-0001). No other ID field is used.'
      : 'Enter or correct the Employee ID using XI-number (e.g. XI-0001). Characters such as O/0 are not guessed.' });
  }
  if (document.ocrUsed) warnings.push({ code: 'OCR_REVIEW', message: 'OCR was used. Check every extracted value against the original PDF, especially O/0 and I/1.' });
  for (const warning of document.warnings || []) warnings.push({ code: warning.code, message: `Page ${warning.pageNumber}: ${warning.message}` });
  return { blocked, fields, sources, warnings, pageCount: document.pageCount, ocrUsed: document.ocrUsed };
}
