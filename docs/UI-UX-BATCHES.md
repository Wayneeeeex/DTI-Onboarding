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

## Batch 3: supervisor and admin workflows (awaiting approval)

- Role-specific instructions and actions that match actual permissions.
- Clearer forms, task-focused filtering, and understandable destructive actions.
- Extend the shared dialog behavior to the remaining editor/review dialogs while
  retaining desktop layouts.

## Batch 4: Navigation and Polish (recommendations required first)

Present recommendations and obtain explicit approval before changing navigation,
deep linking, notification read/dismiss behavior, typography, color conventions,
or decorative motion. The keyboard focus treatment in Batch 1 is functional
accessibility work, not a broader visual redesign.

## Validation

Run `npm run lint`, `npm run test:regression`, `npm run test:ui`, and
`npm run build`. Commit `dist/` with frontend changes as required by AGENTS.md.

The UI tests use headless Microsoft Edge on Windows. On other platforms, install
Playwright Chromium with `npx playwright install chromium`. An installed browser
channel can also be selected through `PLAYWRIGHT_CHANNEL`.

The older database-backed integration suite is separate; use a disposable seeded
database for it. The desktop UI tests intercept all API requests.
