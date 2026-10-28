# Single-employee PDF account creation

## Scope and delivery status

This feature is being delivered in separately approved parts. **Parts 1–4 are
implemented:** transactional account creation, an opt-in local PDF/OCR worker,
authenticated single-employee extraction, and an editable review/confirmation
window in Create User. Automated tests remain deferred at the user's request.
Migration and worker activation are still separate, approved deployment steps;
building the code does not activate the worker or apply migrations.

The agreed final workflow is:

1. An admin uploads a PDF containing one employee's details.
2. Embedded text extraction or local OCR proposes full name, email, and employee ID.
3. The admin reviews and edits those values, selects Division manually, and
   enters Official Start Date manually (optional, matching the existing form).
4. Explicit confirmation creates one account. There is no bulk-creation option.

Multiple or ambiguous employee records must be flagged rather than silently
combined or used to create several accounts. Imported accounts will be employees;
the document must not grant account roles or supply Division/Start Date.

## Part 1: shared account-creation foundation

### Files and responsibilities

- `server/services/userCreationValidation.js`: normalization, field validation,
  duplicate availability checks, and safe user-facing creation errors.
- `server/services/userCreationService.js`: the single-account transaction and
  post-commit welcome email dispatch.
- `server/controllers/adminController.js`: delegates the existing create route to
  the service and translates validation errors into HTTP 400 responses.

`POST /api/admin/users` keeps its existing authorization and response contract:
HTTP **201** with `{ "user": { "id", "fullName", "email", "role" } }` on success.
No frontend or API-client changes are required. Existing administrator/developer
route authorization remains in place; the service itself is not an authorization
boundary. Any future import confirmation endpoint must enforce authorization too.

### Accepted fields

| Field | Handling |
| --- | --- |
| `fullName` | Required, trimmed text; preserved as entered, including Unicode names. |
| `email` | Required, trimmed; must match Full Name with each word title-cased and all spaces removed, followed by `@dti.gov.ph` (e.g. `JermaineEarlLumata@dti.gov.ph`). Capitalization is preserved. |
| `employeeId` | Required, trimmed; must use `XI-` followed by digits (e.g. `XI-0001`). No fixed digit count; leading zeroes are preserved. No OCR character guessing. |
| `role` | Defaults to `EMPLOYEE`; manual creation also accepts `SUPERVISOR` and `ADMIN`, matching the form. `DEVELOPER` is not a creatable form role. |
| `division` | Manually selected; required for employees, optional for other roles. |
| `startDate` | Optional; blank means no official start date. Date-only values remain local midnight; invalid calendar dates are rejected rather than rolled forward. Full ISO-style timestamps remain supported for API compatibility. |
| `supervisorId` | Optional existing-user reference, retained for API compatibility. The current form assigns supervisors after creation. |
| `password` | Optional custom temporary password; otherwise Employee ID, preserving current behaviour. Maximum 72 UTF-8 bytes to avoid bcrypt truncation. Never included in the API response. |

Text fields are limited to the schema's 191 characters and reject control
characters. Validation accepts one object, not an array of accounts. Extra fields
are not written. User input errors return HTTP 400; unexpected failures return
the existing generic HTTP 500 response, not SQL details.

The shared `shared/userIdentityPolicy.js` rules are used by manual creation,
PDF review/extraction, and backend creation/admin identity edits. For example,
`Jermaine Earl Lumata` requires `JermaineEarlLumata@dti.gov.ph`. Every word in the
Full Name field is included, including a middle name or suffix if entered; the
formatter does not infer first/last names or omit middle names. It capitalizes
the first character of each whitespace-separated word and lowercases the rest.

Existing identities are not bulk-converted. Password, role, date and assignment
edits may retain unchanged legacy details. Changing the name, email or employee
ID through the admin editor requires the resulting identity to meet the new
rules. Case-only email edits exclude the current account from duplicate checks.
Login remains case-insensitive for both existing and new accounts. No database
migration is needed for this format change.

### Atomic creation and duplicates

`createUserAccount(input)` validates and normalizes details, checks existing email
and employee ID, and hashes the temporary password before opening a transaction.
All writes then use **the same MySQL connection**:

1. Insert `User` with `mustChangePassword = true`.
2. For employees, insert `OnboardingRecord`, using the first active phase and the
   official start date when supplied. Existing behaviour is preserved when no
   active phase exists: `phaseId` is null. Without an official date, the journey
   starts at creation time.
3. Insert `UserSettings` using the shared defaults: email notifications and 2FA
   enabled, dark mode disabled, timezone `Asia/Manila`.
4. Read the public user response and commit.

Every insert supplies a UUID string. Any failure before commit rolls back all
three records. The best-effort `ensureUserSettings()` helper remains unchanged
for existing readers, but is deliberately not used in this transaction: it uses
pool queries and suppresses errors, which would weaken atomic account creation.

The database's unique email and employee-ID indexes remain authoritative.
Concurrent duplicate inserts are rolled back and reported with the same clear
HTTP 400 duplicate messages as the pre-check. No existing account is overwritten.
Future preview code may reuse `checkNewUserAvailability()`, but final confirmation
must still use `createUserAccount()` to revalidate and handle races.

### Welcome email

Email dispatch starts only after a successful commit and after the connection is
released. Both rejected promises and `{ success: false }` delivery results are
logged separately; an email failure does not undo a committed account or change
the HTTP 201 response into an apparent creation failure. Logs from this service
identify the account by its internal ID, not its temporary password.

This part does not add an email outbox, retry queue, or delivery-status UI.
Email is best-effort; creation success is not a guarantee of email delivery.

## Part 1 verification and deployment

- Automated tests are deferred at the user's request; none are added or run for
  Part 1. Transaction rollback and concurrent duplicate requests still need
  dedicated runtime verification before production rollout.
- Run `npm run lint` and `node --check` on the changed backend JavaScript.
- Compare all inserted columns and unique keys against `schema.sql`. Transaction
  guarantees require transactional tables (InnoDB).
- Part 1 alone requires no new dependency, migration, environment variable, or
  frontend build. Parts 3–4 below add a migration and frontend build requirement.
- Restart the backend after deployment. The bind-mounted Docker development
  setup normally reloads backend edits through nodemon.

## Part 2: local PDF/OCR worker

### Architecture and files

- `server/pdf_ocr/app.py`: internal FastAPI transport, streaming input limits,
  private temporary workspace, a one-document lock, and child-process deadline.
- `server/pdf_ocr/process_pdf.py`: disposable document processor using Poppler
  (`pdfinfo`, `pdftotext`, `pdftoppm`) and Tesseract with English language data.
- `server/pdf_ocr/settings.py`: bounded configuration shared by both processes.
- `server/pdf_ocr/Dockerfile` and `requirements.txt`: separate Python image, with
  pinned FastAPI/Uvicorn versions and native PDF/OCR tools. The build context is
  allowlisted; it does not include employee documents, the project `.env`, or AI data.
- `docker-compose.ocr.yml`: optional overlay for the existing `backend`-based
  development/default Compose files. Existing Compose commands remain unchanged.

This worker does not use HeRO AI, Chroma, Ollama, Supabase, SMTP, or MySQL.
It does not identify employee fields or create accounts. Division and Start Date
are never inferred by this worker; they remain manual fields in the future UI.

### Internal protocol (not a public admin API)

- `GET /health`: reports readiness and configured file/page/time limits. Startup
  checks the native executables and English OCR data.
- `POST /extract?ocr=auto`: raw `application/pdf` body, not multipart or a remote
  URL. One PDF is processed; callers cannot provide filesystem paths.
- `ocr=always`: explicitly OCR every page when a partial or unreliable text layer
  makes automatic extraction unsuitable. Only `auto` and `always` are accepted.

In automatic mode, each page gets embedded text and word positions first. Pages
without at least 40 alphanumeric characters and six words of usable text fall
back to OCR. This is a heuristic, not proof that all visible text was extracted:
scans with a substantial embedded header may require `ocr=always`. Mixed PDFs
are handled page by page, rather than forcing all pages down one path.

OCR renders at up to 300 DPI, reducing resolution for large pages to stay within
the pixel budget. The result includes `pageCount`, `ocrUsed`, `warnings`, and a
`pages` array. Each page has `pageNumber`, `method` (`embedded` or `ocr`), `text`,
and `words`. Words include text, line number, a normalized rectangle
(`left`, `top`, `width`, `height`, each from 0 to 1), and Tesseract confidence from
0 to 1 (null for embedded text). Confidence is a word-recognition signal, not a
claim that an employee's identity or extracted field is correct.

Errors use `{ "detail": { "code": "...", "message": "..." } }`. The worker
returns 400 for invalid mode/signature, 413 for oversized bodies, 415 for unsupported
content types/encoding, 408 for upload timeout, 429 when already busy, 422 for
unreadable/protected/over-limit documents, and 504 for processing timeout. Native
tool stderr and document contents are not logged. Empty pages generate a warning.

### Isolation, limits, and cleanup

The optional overlay runs the worker as a non-root user with a read-only
filesystem, dropped capabilities, no new privileges, and a private 256 MiB tmpfs.
There are no published host ports, shared upload volumes, or database credentials.
Only the backend and worker join `pdf-ocr-private`, an **internal Docker network**;
the worker has no external network connection. Never attach it to the public/default
network or expose `/extract` directly to browsers or the intranet.

Default limits:

| Setting | Default | Supported range |
| --- | --- | --- |
| `PDF_OCR_MAX_BYTES` | 0 (no cap) | 0 disables; positive integer sets a cap |
| `PDF_OCR_MAX_PAGES` | 0 (no cap) | 0 disables; positive integer sets a cap |
| `PDF_OCR_TIMEOUT_SECONDS` | 120 seconds | 10–180 seconds |

Other fixed limits: one document at a time (no queue), 30-second upload deadline,
12 million rendered pixels per page, 200,000 result characters, 20,000 result words,
8 MiB embedded layout, and 64 MiB per native-tool output file. Docker limits the
worker to one CPU, 768 MiB memory, and 64 processes/threads.

The per-admin scan quota is disabled. For existing deployments, remove old
`PDF_OCR_MAX_BYTES` / `PDF_OCR_MAX_PAGES` overrides or set both to `0` in the
backend and worker environments, then restart/recreate both services. Resource,
session and account-uniqueness protections still apply.

Processing runs in a new process group. The HTTP parent kills the group on
timeout/cancellation, including native tools, before removing the private
temporary directory. Page images are removed as each page finishes; source PDFs
and other temporary files are removed on success or handled failure. The tmpfs
is non-persistent and disappears when the container stops. There is no retention
store or shared persistent result directory. A client disconnect after upload
may let processing run to completion or its deadline; the same cleanup still applies.

### Build, verify, and activation

Compose configuration and image building do not start the worker or recreate the
backend:

```sh
docker compose -f docker-compose.dev.yml -f docker-compose.ocr.yml config --quiet
docker compose -f docker-compose.dev.yml -f docker-compose.ocr.yml build pdf-ocr
```

Automated tests remain deferred. Part 2 verification covers Python syntax,
installed native tools and OCR language data, the image's internal health
endpoint, Compose configuration, and repository lint. No employee documents are
used and no account records are created. Extraction accuracy and layout behaviour
still need representative normal/scanned sample PDFs before rollout.

**Activate only after approval.** Starting just the worker does not restart other
services:

```sh
docker compose -f docker-compose.dev.yml -f docker-compose.ocr.yml up -d --no-deps pdf-ocr
```

Part 3 adds the backend client. To apply the overlay's `PDF_OCR_URL` and private
network membership, the backend must later be recreated with both Compose files
(not merely restarted). The URL is not a Vite variable and must never go into the
browser bundle. Subsequent worker management should also use both Compose files.

The main `docker-compose.yml` can use the same overlay. The ignored local NAS
Compose file instead names its application service `app`, not `backend`: do not
merge this overlay into it unchanged. NAS integration must apply the environment
and network override to `app`, retaining its existing default network, before an
approved deployment. A bare host-run backend requires a separately reviewed
loopback-only worker connection; the default overlay intentionally publishes no port.

## Part 3: secure upload, field extraction, and preview

### Authorization and endpoints

All endpoints are below `/api/admin/user-imports`, after the existing bearer-token,
server-side session, and role middleware. Administrators may use the feature;
developer accounts are allowed only outside production. Responses are `no-store`.
The import router also checks the current database role, so a role downgrade
does not retain import privileges until an older access token expires.

| Method/path | Behaviour |
| --- | --- |
| `GET /config` | Reports worker/migration readiness and effective size/page limits. Unavailable processing leaves the manual form usable. Never returns the internal worker URL. |
| `POST /preview?ocr=auto` | Accepts one raw `application/pdf` body. `ocr=always` requests a full OCR re-scan. Returns one editable preview or a blocking explanation; never creates an account. |
| `POST /:draftId/confirm` | Accepts reviewed fields, manual Division/Start Date, and `reviewed: true`; revalidates and creates one Employee account. |
| `DELETE /:draftId` | Discards a pending preview belonging to this admin and session. Completed confirmation guards are not removed by this endpoint. |

The backend uses built-in Express raw-body parsing, not a public upload directory
or a new npm upload dependency. File signatures are checked as well as the MIME
type; compressed bodies, multipart uploads, arrays of files, and oversized bodies
are not supported. Import routes bypass the application's general 50 MiB body
parsers: authorization runs first, then bounded raw-PDF parsing or a 16 KiB JSON
confirmation parser. A 30-second upload deadline, eight scans per administrator per
15 minutes, and one in-flight scan per backend process bound resource use. The
worker independently enforces its own limits and one-document lock.

The backend forwards the bounded PDF buffer to the configured worker with a
deadline and response-size cap. Caller-supplied worker URLs, redirect targets,
paths, and original filenames are never forwarded. Backend PDF buffers are
cleared after processing; the worker removes its private temporary files. Original
PDFs and raw OCR output are never written to the database, public uploads,
Supabase, HeRO AI, or an AI knowledge base. Cancelling the browser request aborts
the backend request; a worker already processing may finish or reach its deadline
before cleanup, as described in Part 2.

### Conservative single-employee extraction

`server/services/pdfEmployeeExtraction.js` looks for explicit full-name labels
(`Full Name`, `Employee Name`, `Name`, `Name of Employee`) and nearby email/XI ID
values. A label may have its value on the next nonempty line. Adjacent labelled
First/Given, optional Middle, and Last/Surname fields can be combined when they
belong to one small region. It never guesses names from email usernames, corrects
O/0 or I/1, or extracts Division/Start Date for account creation.

At least two identity field types must be found in a common page region (within
12 nonempty text lines); a missing third field remains blank for manual entry.
Repeated identical values are collapsed. Distinct candidate names, emails, or
XI-style IDs, conflicting name parts, roster labels, or insufficient association
evidence **block creation from the PDF**. The UI does not provide a candidate
selector or a bulk table. Unique fields include page/method/snippet evidence.
If separate name-part labels are detected but cannot be combined in one small
region, they are treated as ambiguous, not ignored in favour of an email/ID pair.
Unusually long text lines (over 2,048 characters) also block extraction rather
than running expensive pattern matching or silently ignoring possible identities.

This is deliberately conservative and layout-dependent, not a guarantee that a
PDF contains only one person. HR footer contact addresses, alternate name formats,
multi-page identity fields, or unrelated `Name` labels can trigger a safe rejection.
Admin review and the manual creation fallback remain essential. Representative
normal/scanned PDFs are still required to assess accuracy; no sample documents
or automated extraction tests have been run as part of this implementation.

Existing email and employee-ID matches are flagged in the preview without
overwriting accounts. Final confirmation repeats validation and unique-key checks
inside the creation transaction. Changing a conflicting value requires reviewing
and acknowledging the corrected details again.

For CS Form 212/PDS documents, only Section I (Personal Information) supplies
the applicant's identity; family/reference sections do not count as additional
employees. The Employee ID is taken **only from field 15, Agency Employee No.**
Field 14 and other ID numbers are ignored, even when they resemble `XI-number`.
An empty/unreadable field 15 leaves Employee ID blank for admin correction; there
is no fallback to another ID field. Name parts and email may be separated within
the same Personal Information section without triggering the generic proximity
limit. PDF email capitalization is normalized only when its address already
matches the full-name email case-insensitively; a different mailbox is not invented.

### Preview ownership and privacy

`migrations/013-add-user-import-drafts.sql` adds `UserImportDraft` (InnoDB). It stores
only a random ID, admin/session references, creation/expiry timestamps, confirmation
state, resulting user reference, and a normalized confirmation-payload hash. It
stores no PDF, filename, extracted fields, snippets, raw OCR text, or password.
The hash is an idempotency comparison, not encryption or a document identity proof.

Pending previews expire after 15 minutes and are best-effort discarded on modal
close/re-scan. A five-minute cleanup removes expired pending rows and all records
older than 24 hours. Logout/session deletion and admin deletion cascade to the
metadata earlier. If a created employee is later deleted, its reference becomes
null, but that completed preview still cannot be reused to create another account.

Background processing, readiness checks, and preview timers do not refresh user
activity. The backend rechecks session validity after OCR, and confirmation uses
the normal session middleware. A new login has a different session ID and cannot
reuse an older preview, even for the same administrator.

## Part 4: editable review and single-account confirmation

`src/app/admin/UserPdfImportDialog.jsx` is opened by **Import one employee from PDF**
inside Create User. The manual form remains separate and is not auto-submitted or
overwritten. The review window:

- Accepts one file, displays limits, and allows automatic extraction or a full OCR
  re-scan; scanning alone never creates an account.
- Shows editable Full Name, DTI Email, and Employee ID, with source evidence and
  missing/invalid/duplicate/OCR warnings. Conflicting documents cannot be confirmed.
- Starts Division and Official Start Date blank every time. Division is required
  and chosen from shared `USER_DIVISIONS`; Start Date is entered manually or left
  blank. Imported role is fixed to `EMPLOYEE` on the server, regardless of body fields.
- Requires explicit acknowledgement of the latest edits and one **Confirm and
  create one employee** action. Editing any field clears acknowledgement.
- Shows preview expiry, blocks new creation after expiry, and prevents closing or
  duplicate clicks while confirmation is in flight.
- Provides a browser-local link to the chosen original PDF for comparison. The
  file and extracted values stay in component memory, never browser storage.
  Object URLs are revoked when replaced/closed and on successful creation.

Confirmation locks the owned draft row (`SELECT ... FOR UPDATE`) on the **same
connection/transaction** as `User`, `OnboardingRecord`, and `UserSettings` inserts.
Marking the draft completed and storing the result happen in that transaction too.
One successful confirmation returns HTTP 201. Retrying the same normalized payload
returns the existing user with HTTP 200 and `replayed: true`, without another insert
or welcome email. A changed payload on a completed draft returns HTTP 409.

After a network/5xx error, the UI freezes the attempted values and offers **Retry
same confirmation**, not a fresh submission. Completed-result recovery is allowed
after the preview's new-creation deadline while the original session/guard remains
valid. A still-pending expired draft returns 410. Validation errors remain editable.
If the outcome is uncertain, check the user list before starting another import.

Welcome email HTML escapes document-derived name/credential values. Delivery is
still best-effort and occurs only after commit; a replay does not resend it.

## Deployment prerequisites for Parts 3–4

1. Apply migration 012 if not already present, then
   `migrations/013-add-user-import-drafts.sql` to the backend's intended MySQL
   database. Verify InnoDB, columns, and the owner/session/result foreign keys.
   Do not rerun `schema.sql` against an existing database.
2. Build the OCR image and confirm the private network/resource settings.
3. **With deployment approval**, activate the worker and recreate only the backend
   with the overlay so it receives `PDF_OCR_URL` and private network membership:

   ```sh
   docker compose -f docker-compose.dev.yml -f docker-compose.ocr.yml up -d --no-deps pdf-ocr
   docker compose -f docker-compose.dev.yml -f docker-compose.ocr.yml up -d --no-deps backend
   ```

   MySQL/Redis containers and their volumes do not need resetting. The NAS `app`
   service requires its own matching override, as explained above.
4. Run `npm run build` for the changed frontend and retain the generated `dist/`
   changes. Restart the backend where nodemon is not used, then hard-refresh.
5. Check backend/worker readiness and manually evaluate representative PDFs before
   relying on extraction. Automated tests were intentionally not added or run;
   functional extraction, concurrent confirmation, and UI edge cases still need
   dedicated evaluation. Lint/build/syntax verification does not establish OCR accuracy.

Without a worker connection or migration, the review window explains the missing
prerequisite and disables scanning; manual creation continues to work.

## Remaining part — approval required

5. Final verification, lint/build as applicable, documentation, and separately
   approved deployment. Automated tests remain deferred unless requested.
