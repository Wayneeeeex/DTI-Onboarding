// Deliberately conservative, label-based extraction. Never infer a name from
// an email address or offer a choice between several employee identities.
// Bounded repetitions prevent long malformed PDF lines from monopolizing Node.
const EMAIL = /(?<![A-Z0-9._%+-])[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,189}\.[A-Z]{2,24}(?![A-Z0-9-])/giu;
const EMPLOYEE_ID = /\bDTI\s*[-–—]\s*[A-Z0-9]{4}\s*[-–—]\s*[A-Z0-9]{4}\b/giu;
const FULL_NAME_LABEL = /^(?:employee(?:'s)?\s+(?:full\s+)?name|full\s+name|name\s+of\s+(?:the\s+)?employee|name)(?:\s*[:：]\s*|\s*[-–—]\s+|$)(.*)$/iu;
const NAME_PART_LABEL = /^(first\s+name|given\s+name|middle\s+name|last\s+name|surname)(?:\s*[:：]\s*|\s*[-–—]\s+|$)(.*)$/iu;
const NEXT_LABEL = /\s+(?:e-?mail(?:\s+address)?|employee\s+(?:id|number)|id\s*(?:no\.?|number)|division|start\s+date)\s*[:：]/iu;
const VALID_EMAIL = /^[A-Z0-9._%+-]+@dti\.gov\.ph$/iu;
const VALID_ID = /^DTI-\d{4}-\d{4}$/;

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
    if (selected.length === candidates.length && Math.max(...selected.map(s => s.line)) - Math.min(...selected.map(s => s.line)) <= 12) return selected;
  }
  return null;
}

export function extractSingleEmployee(document) {
  const names = new Map(), emails = new Map(), ids = new Map();
  const firstNames = new Map(), middleNames = new Map(), lastNames = new Map();
  const warnings = [];
  let roster = false;
  let oversizedLine = false;
  for (const page of document.pages) {
    const lines = page.text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (line.length > 2048) { oversizedLine = true; continue; }
      const source = { pageNumber: page.pageNumber, method: page.method, line: index, snippet: line.slice(0, 240) };
      if (/\b(?:employee\s+(?:list|roster)|list\s+of\s+employees|staff\s+(?:list|roster))\b/iu.test(line)) roster = true;
      for (const match of line.matchAll(EMAIL)) addCandidate(emails, match[0].toLowerCase(), source);
      for (const match of line.matchAll(EMPLOYEE_ID)) {
        addCandidate(ids, match[0].replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-').toUpperCase(), source);
      }
      const full = line.match(FULL_NAME_LABEL);
      if (full) {
        const value = nameValue(full[1].trim() || lines[index + 1] || '');
        if (value) addCandidate(names, value, source);
      }
      const part = line.match(NAME_PART_LABEL);
      if (part) {
        const value = (part[2].trim() || lines[index + 1] || '').replace(/\s+/g, ' ').trim().split(NEXT_LABEL)[0].trim();
        if (value.length <= 191 && /^[\p{L}\p{M}][\p{L}\p{M}\s.,'’-]*$/u.test(value)) {
          const target = /^(?:first|given)/i.test(part[1]) ? firstNames : /^middle/i.test(part[1]) ? middleNames : lastNames;
          addCandidate(target, value, source);
        }
      }
    }
  }
  let combinedNameParts = false;
  if (firstNames.size === 1 && lastNames.size === 1 && middleNames.size <= 1) {
    const pieces = [firstNames.values().next().value, ...(middleNames.size ? [middleNames.values().next().value] : []), lastNames.values().next().value];
    const sources = neighboringSources(pieces);
    if (sources && Math.max(...sources.map(s => s.line)) - Math.min(...sources.map(s => s.line)) <= 4) {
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
      const { line, ...evidence } = matchingSources[index];
      sources[candidate.field] = evidence;
    });
    if (!fields.fullName) warnings.push({ code: 'NAME_MISSING', message: 'A labelled full name was not found. Enter it manually after checking the PDF.' });
    if (!VALID_EMAIL.test(fields.email)) warnings.push({ code: 'EMAIL_REVIEW', message: 'Enter or correct the employee’s DTI email address.' });
    if (!VALID_ID.test(fields.employeeId)) warnings.push({ code: 'ID_REVIEW', message: 'Enter or correct the Employee ID (DTI-YYYY-NNNN). Characters such as O/0 are not guessed.' });
  }
  if (document.ocrUsed) warnings.push({ code: 'OCR_REVIEW', message: 'OCR was used. Check every extracted value against the original PDF, especially O/0 and I/1.' });
  for (const warning of document.warnings || []) warnings.push({ code: warning.code, message: `Page ${warning.pageNumber}: ${warning.message}` });
  return { blocked, fields, sources, warnings, pageCount: document.pageCount, ocrUsed: document.ocrUsed };
}
