import { useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Upload, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import Dialog from '../../components/ui/Dialog';
import Input from '../../components/ui/Input';
import { api, ApiError } from '../../lib/api';
import { C } from '../../lib/theme';
import { USER_DIVISIONS, PDF_IMPORT_DEFAULT_MAX_BYTES } from '../../../shared/userImportPolicy';
import './UserPdfImportDialog.css';
import { isValidDtiEmail, isValidEmployeeId, emailFormatMessage } from '../../../shared/userIdentityPolicy';

const EMPTY_FIELDS = { fullName: '', email: '', employeeId: '', division: '', startDate: '' };

export default function UserPdfImportDialog({ token, onClose, onCreated }) {
  const [config, setConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState(null);
  const [preview, setPreview] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [focused, setFocused] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState(null);
  const [uncertain, setUncertain] = useState(false);
  const [created, setCreated] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const request = useRef(null);
  const configRequest = useRef(null);
  const draftId = useRef(null);
  const payload = useRef(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const cancelButton = useRef(null);
  const fileInput = useRef(null);
  const pickerButton = useRef(null);

  async function loadConfig() {
    configRequest.current?.abort();
    const controller = new AbortController();
    configRequest.current = controller;
    setConfigLoading(true);
    try {
      const result = await api.admin.getPdfImportConfig(token, controller.signal);
      if (alive.current && !controller.signal.aborted) setConfig(result);
    } catch (cause) {
      if (alive.current && !controller.signal.aborted) setConfig({ available: false, message: cause.message || 'Unable to check PDF processing availability.' });
    } finally {
      if (alive.current && !controller.signal.aborted) setConfigLoading(false);
    }
  }

  useEffect(() => {
    alive.current = true;
    loadConfig();
    return () => {
      alive.current = false;
      request.current?.abort();
      configRequest.current?.abort();
      if (draftId.current) api.admin.discardPdfUser(token, draftId.current).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!file) { setFileUrl(null); return; }
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!deadline) { setSecondsLeft(null); return; }
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  function discardPreview() {
    if (draftId.current) api.admin.discardPdfUser(token, draftId.current).catch(() => {});
    draftId.current = null;
    setPreview(null);
    setDeadline(null);
    setReviewed(false);
    setFields(EMPTY_FIELDS);
    payload.current = null;
  }

  function chooseFile(event) {
    const chosen = Array.from(event.target.files || []);
    // A cancelled picker keeps the current selection; clearing the input lets
    // the same file be chosen again after removal or a validation failure.
    event.target.value = '';
    if (!chosen.length) return;
    setError(null);
    discardPreview();
    setFile(null);
    if (chosen.length !== 1 || !/\.pdf$/i.test(chosen[0].name)) {
      setError('Choose one PDF for one employee. Multiple-file and bulk imports are not supported.');
      event.target.value = '';
      return;
    }
    const maxBytes = config?.maxBytes ?? PDF_IMPORT_DEFAULT_MAX_BYTES;
    if (!chosen[0].size || (maxBytes > 0 && chosen[0].size > maxBytes)) {
      setError('The PDF is empty or exceeds the displayed file-size limit.');
      event.target.value = '';
      return;
    }
    setFile(chosen[0]);
  }

  async function scan(mode = 'auto') {
    if (!file || !config?.available || busy.current || uncertain) return;
    busy.current = true;
    discardPreview();
    setError(null);
    setScanning(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await api.admin.previewPdfUser(token, file, mode,
        AbortSignal.any([controller.signal, AbortSignal.timeout(250000)]));
      if (!alive.current || controller.signal.aborted) return;
      setPreview(result);
      if (!result.blocked && result.draftId) {
        draftId.current = result.draftId;
        setFields({ ...EMPTY_FIELDS, fullName: result.fields.fullName || '', email: result.fields.email || '', employeeId: result.fields.employeeId || '' });
        setDeadline(Date.now() + Math.max(0, result.expiresAt - result.serverNow));
      }
    } catch (cause) {
      if (alive.current && !controller.signal.aborted) setError(cause instanceof ApiError ? cause.message : 'PDF processing did not finish. Try again or create the account manually.');
    } finally {
      busy.current = false;
      if (alive.current && !controller.signal.aborted) setScanning(false);
    }
  }

  function updateField(name, value) {
    setFields(current => ({ ...current, [name]: value }));
    setReviewed(false);
    setError(null);
  }

  const duplicateEmail = preview?.duplicates?.email && fields.email.trim().toLowerCase() === preview.fields.email.toLowerCase();
  const duplicateId = preview?.duplicates?.employeeId && fields.employeeId.trim() === preview.fields.employeeId;
  const valid = fields.fullName.trim() && isValidDtiEmail(fields.email, fields.fullName) && isValidEmployeeId(fields.employeeId) && fields.division && !duplicateEmail && !duplicateId;
  const expired = secondsLeft === 0;
  const locked = confirming || uncertain;
  const canConfirm = !confirming && (uncertain || (preview?.draftId && !preview.blocked && !expired && valid && reviewed));

  async function confirm(event) {
    event.preventDefault();
    if (!canConfirm || busy.current) return;
    busy.current = true;
    setConfirming(true);
    setError(null);
    if (!payload.current) payload.current = { ...fields, fullName: fields.fullName.trim(), email: fields.email.trim(), employeeId: fields.employeeId.trim(), reviewed: true };
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await api.admin.confirmPdfUser(token, draftId.current, payload.current,
        AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]));
      if (!alive.current) return;
      draftId.current = null;
      setUncertain(false);
      setCreated(result.user);
      setFile(null);
      setPreview(null);
      setFields(EMPTY_FIELDS);
      setDeadline(null);
      payload.current = null;
      onCreated(result.user);
    } catch (cause) {
      if (!alive.current || controller.signal.aborted) return;
      setError(cause instanceof ApiError ? cause.message : 'The confirmation response was not received. Retry this same confirmation to check the result safely.');
      const ambiguous = !cause.status || cause.status >= 500 || cause.status === 409;
      setUncertain(ambiguous);
      if (!ambiguous) payload.current = null;
    } finally {
      busy.current = false;
      if (alive.current) setConfirming(false);
    }
  }

  function evidence(field) {
    const source = preview?.sources?.[field];
    return source ? <details style={{ marginTop: 6, color: C.slate, fontSize: 12 }}>
      <summary>Source: page {source.pageNumber} · {source.method === 'ocr' ? 'OCR' : 'PDF text'}</summary>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{source.snippet}</p>
    </details> : <p style={{ margin: '5px 0 0', color: C.slate, fontSize: 12 }}>Not confidently extracted. Check the PDF and enter this value.</p>;
  }

  const labelStyle = { display: 'block', fontSize: 12, fontWeight: 700, color: C.slate, marginBottom: 7 };
  const maxBytes = config?.maxBytes ?? PDF_IMPORT_DEFAULT_MAX_BYTES;
  const uploadDisabled = scanning || locked || configLoading || !config?.available;
  return <Dialog label="Import one employee from PDF" onClose={onClose} busy={confirming} initialFocusRef={cancelButton}
    style={{ maxWidth: 690, padding: 26 }}>
    <h2 tabIndex={-1} data-dialog-title style={{ margin: '0 0 10px', fontSize: 22 }}>Import one employee from PDF</h2>
    <p style={{ color: C.slate, fontSize: 13, lineHeight: 1.6 }}>Upload a PDF for one employee, then review the extracted details before creating their Employee account.</p>
    {created ? <>
      <p role="status" style={{ color: C.teal }}><CheckCircle2 size={18} aria-hidden="true" /> {created.fullName}’s account is ready.</p>
      <p style={{ color: C.slate, fontSize: 13 }}>The account requires a password change on first login. Supervisor and peer-partner assignments remain in Users &amp; Assignments.</p>
    </> : <>
      {configLoading ? <p role="status">Checking PDF worker availability…</p> : !config?.available ? <div role="status" style={{ padding: 12, background: C.ice, borderRadius: 12 }}>
        <p>{config?.message || 'PDF scanning is unavailable.'}</p>
        <button type="button" className="ui-button-secondary" onClick={loadConfig}>Check again</button>
      </div> : null}
      <div style={{ marginTop: 22 }}>
        <label htmlFor="employee-import-pdf" style={labelStyle}>Single-employee PDF</label>
        <input ref={fileInput} id="employee-import-pdf" aria-label="Single-employee PDF" type="file" accept=".pdf,application/pdf" onChange={chooseFile}
          disabled={uploadDisabled} hidden />
        <button ref={pickerButton} type="button" className={`employee-pdf-picker${file ? ' employee-pdf-picker-selected' : ''}`}
          disabled={uploadDisabled} onClick={() => fileInput.current?.click()} aria-describedby="employee-pdf-limits">
          <span className="employee-pdf-icon"><FileText size={25} aria-hidden="true" /></span>
          <span style={{ minWidth: 0, flex: 1 }}>
            <span className="employee-pdf-title">{file ? file.name : 'Choose an employee PDF'}</span>
            <span className="employee-pdf-caption">{file ? `${(file.size / 1024 / 1024).toFixed(2)} MiB · ${scanning ? 'Scanning…' : preview ? 'Scanned' : 'Ready to scan'}` : 'Select one file from your computer'}</span>
          </span>
          <span className="employee-pdf-browse">{file ? 'Change file' : 'Browse files'}</span>
        </button>
        <p id="employee-pdf-limits" className="employee-pdf-caption" style={{ margin: '10px 0 0', lineHeight: 1.6 }}>
          PDF only · {maxBytes ? `Up to ${(maxBytes / 1024 / 1024).toFixed(1)} MiB` : 'No file-size cap'} · {config?.maxPages ? `${config.maxPages} pages maximum` : 'No page-count cap'}<br />
          Scanned and text-based PDFs are supported.
        </p>
        {file && <div className="employee-pdf-file-actions">
          {fileUrl && <a href={fileUrl} target="_blank" rel="noopener noreferrer">Open original PDF <span className="employee-pdf-caption">(new tab)</span></a>}
          <button type="button" className="employee-pdf-remove" disabled={uploadDisabled} onClick={() => { discardPreview(); setFile(null); setError(null); pickerButton.current?.focus(); }}>
            <X size={14} aria-hidden="true" /> Remove file
          </button>
        </div>}
      </div>
      {!uncertain && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '14px 0' }}>
        <button type="button" className="ui-button-primary" style={{ cursor: !file ? 'not-allowed' : undefined }} disabled={!file || !config?.available || scanning || confirming} onClick={() => scan('auto')}>
          {scanning ? <><Loader2 className="employee-pdf-spinner" size={15} aria-hidden="true" /> Scanning…</> : <><Upload size={15} aria-hidden="true" /> {preview ? 'Scan again' : 'Scan PDF'}</>}
        </button>
        {preview && <button type="button" className="ui-button-secondary" disabled={scanning || confirming} onClick={() => scan('always')}>Re-scan all pages with OCR</button>}
      </div>}
      {!preview && !scanning && !uncertain && <p style={{ color: C.slate, fontSize: 12, margin: '0 0 16px', lineHeight: 1.6 }}>
        {file ? 'Next: scan the PDF to review the extracted details.' : 'Choose a PDF to enable scanning.'} Scanning does not create an account.
      </p>}
      {scanning && <p role="status" style={{ fontSize: 13, color: C.slate }}>Processing locally. This may take a few minutes. Closing this window cancels your request; background processing does not keep your session alive.</p>}
      {preview?.warnings?.length > 0 && <div role="status" style={{ padding: '10px 16px', background: C.ice, borderRadius: 12, fontSize: 13 }}>
        <strong><AlertTriangle size={15} aria-hidden="true" /> {preview.blocked ? 'Cannot create an account from this PDF' : 'Review required'}</strong>
        <ul style={{ paddingLeft: 18, lineHeight: 1.6 }}>{preview.warnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}</ul>
      </div>}
      {preview && !preview.blocked && preview.draftId && <form onSubmit={confirm} style={{ marginTop: 18 }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <div><Input id="pdf-import-name" label="Full Name" value={fields.fullName} onChange={value => updateField('fullName', value)} loading={locked} required focused={focused} setFocused={setFocused} />{evidence('fullName')}</div>
          <div><Input id="pdf-import-email" label="DTI Email" type="email" value={fields.email} onChange={value => updateField('email', value)} loading={locked} required focused={focused} setFocused={setFocused}
            error={duplicateEmail ? 'This email is already registered.' : fields.email && !isValidDtiEmail(fields.email, fields.fullName) ? emailFormatMessage(fields.fullName) : null} />{evidence('email')}</div>
          <div><Input id="pdf-import-id" label="Employee ID" value={fields.employeeId} onChange={value => updateField('employeeId', value)} loading={locked} required focused={focused} setFocused={setFocused}
            error={duplicateId ? 'This Employee ID is already registered.' : fields.employeeId && !isValidEmployeeId(fields.employeeId) ? 'Use XI- followed by digits (e.g. XI-0001); check O/0 and I/1 carefully.' : null} />{evidence('employeeId')}</div>
          <div>
            <label htmlFor="pdf-import-division" style={labelStyle}>Division — select manually (required)</label>
            <select id="pdf-import-division" required value={fields.division} disabled={locked} onChange={event => updateField('division', event.target.value)}
              style={{ width: '100%', padding: 12, borderRadius: 12, border: `1px solid ${C.seaFog}`, background: C.canvas, color: C.midnight }}>
              <option value="">Select Division</option>{USER_DIVISIONS.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
          <Input id="pdf-import-start" label="Official Start Date — enter manually (optional)" type="date" value={fields.startDate} onChange={value => updateField('startDate', value)} loading={locked} focused={focused} setFocused={setFocused} />
        </div>
        <p style={{ color: C.slate, fontSize: 12 }}>The temporary password is the confirmed Employee ID. The employee must change it on first login.</p>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.6 }}>
          <input type="checkbox" checked={reviewed} disabled={locked || expired} onChange={event => setReviewed(event.target.checked)} />
          I verified the name, email and Employee ID against the PDF, selected the Division, and entered or deliberately left blank the Start Date. Create one Employee account only.
        </label>
        <p role={expired ? 'alert' : undefined} style={{ color: expired ? C.red : C.slate, fontSize: 12 }}>
          {expired ? uncertain ? 'This preview expired for new creation. You can still retry the same confirmation to recover a completed result.'
            : 'This preview expired. Scan the document again before creating an account.' : secondsLeft !== null ? `Preview expires in ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}.` : ''}
        </p>
        {uncertain && <p role="alert" style={{ color: C.red, fontSize: 13 }}>Keep these details unchanged. Retry this confirmation to recover the existing result safely. Check the user list before starting a new import.</p>}
        <button type="submit" className="ui-button-primary" disabled={!canConfirm}>
          {confirming ? 'Confirming…' : uncertain ? 'Retry same confirmation' : 'Confirm and create one employee'}
        </button>
      </form>}
      {error && <p role="alert" style={{ color: C.red, fontSize: 13, lineHeight: 1.6 }}>{error}</p>}
    </>}
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24, paddingTop: 18, borderTop: `1px solid ${C.seaFog}` }}>
      <button ref={cancelButton} type="button" className="ui-button-secondary" disabled={confirming} onClick={onClose}>
        {created ? 'Done' : scanning ? 'Cancel scan' : 'Close'}
      </button>
    </div>
  </Dialog>;
}
