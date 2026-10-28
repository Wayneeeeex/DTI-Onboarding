# Desktop UI/UX improvement batches

Mobile layout work is excluded. Each implementation batch stops for user approval
before the next one begins.

## Batch 1: shared desktop foundations (approved and pushed)

- Nonblocking action messages across employee, supervisor, and admin screens.
- Shared confirmation dialogs with explicit Cancel and action buttons.
- Focus containment, background isolation, Escape handling, and focus restoration
  for privacy, password-change, account-recovery, quiz, and module-detail dialogs.
- Keyboard-operable password visibility controls, named switches, input error
  descriptions, and visible keyboard focus.
- Settings load errors with retry; immediate serialized saves; restoration of the
  last confirmed values on failure; retry of the intended change.
- Desktop browser tests with intercepted API requests; no real account changes.

## Batch 2: employee journey (implemented; awaiting review)

- One clear next action on the dashboard, with revisions and upcoming work easy
  to find.
- Time-appropriate dashboard greetings and accurate progress wording.
- Plain checklist statuses and a clearer distinction between employee actions and
  steps awaiting review.
- Upload instructions and feedback before and during submission.
- User-specific lesson progress and a reliable continue-learning action.

The "Remember this device" checkbox is unchanged at the user's request. Saved
lesson positions are specific to the employee and this computer. Anonymous legacy
positions are not inherited because their account ownership cannot be determined.
Lesson completion is confirmed by the server through Finish or quiz grading;
opening the last lesson does not itself complete a module.

## Batch 3: supervisor and admin workflows (A–D approved; implemented for review)

- Role-specific progress-tracker instructions, plain review statuses, and
  admin-only document review controls.
- Employee/document context in reviews; required revision instructions; inline
  save errors that preserve drafts; protection while a review is saving.
- Scheduling guidance, named fields, inline errors, preserved selections, and
  success messages for scheduling and rescheduling.
- Account-role/assignment and phase-completion guidance; assignment selections
  reset when switching the assignment type; existing employee-ID deletion
  confirmation retained.
- Item-specific archive/delete confirmations describing the affected records.
- Shared keyboard/focus behavior across 16 remaining supervisor/admin dialogs,
  including nested reviews and the employee progress drawer. Existing desktop
  layouts are retained; saving prevents dismissal and further edits.
- Quiz builder editing/saving waits for saved questions to load; a failed load
  offers Retry instead of allowing existing questions to be overwritten.

Existing search and filters remain. No new filters, mobile work, navigation,
notification behavior, or broader visual polish were added. Batch 3 browser
checks intercept API requests and do not change real employee records.

## Batch 4: Navigation and Polish (recommendations required first)

Present recommendations and obtain explicit approval before changing navigation,
deep linking, notification read/dismiss behavior, typography, color conventions,
or decorative motion. The keyboard focus treatment in Batch 1 is functional
accessibility work, not a broader visual redesign.

## Validation

### Approved employee overview-card follow-up

The employee dashboard's bottom banner is now an onboarding overview with the
current phase, official start date, server-provided overall progress and assigned
step counts. The red badge is reserved for real attention items; normal, waiting,
completed, loading and unavailable states have distinct wording. Missing progress
is shown as unavailable, not an invented zero or success claim.

The card provides a checklist/attention action and a contextual learning action
using existing navigation callbacks and next-step availability rules. The old
nonfunctional "Remind me later" button and decorative circles are removed. The
redesign is scoped to this card; no onboarding rules, notification behaviour or
navigation routes change. It supports both themes, retains keyboard focus styles,
and adds no decorative motion. Verification uses lint/build; automated tests remain
deferred at the user's request.
Light/dark visual previews use synthetic employee data with API requests
intercepted, without accessing or changing real employee records.

Run `npm run lint`, `npm run test:regression`, `npm run test:ui`, and
`npm run build`. Commit `dist/` with frontend changes as required by AGENTS.md.

The UI tests use headless Microsoft Edge on Windows. On other platforms, install
Playwright Chromium with `npx playwright install chromium`. An installed browser
channel can also be selected through `PLAYWRIGHT_CHANNEL`.

The older database-backed integration suite is separate; use a disposable seeded
database for it. The desktop UI tests intercept all API requests.
