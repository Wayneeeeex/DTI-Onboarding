Run `npm run test:regression` for the isolated Node.js regression tests.
They mock network/database results and never connect to the configured database.

Coverage includes QA route authorization, upload ownership and supervisor access,
local download signatures and expiry, quiz answer-key filtering and grading,
session refresh concurrency, refresh failures, logout races, and cookie settings.
Session-limit tests cover the exact 30-minute idle and 5-hour absolute boundaries,
one-time 3-hour extension up to the 8-hour cap, activity-only renewal,
sleep/restart, server-side JWT rejection, clock skew, and cross-tab session
synchronization. These tests use fake clocks and in-memory rows.
Employee journey tests also cover next-step priorities, phase/schedule availability,
plain-language statuses, local-time greetings, and per-employee learning positions.

The older `tests/run-all-tests.js` suite starts the application and writes to its
configured database. Use a disposable, seeded test database for that suite.
