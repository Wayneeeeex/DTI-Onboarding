import { TestSuite, assert, assertEqual } from './runner.js';
import { apiRequest } from './test-client.js';
import { query, queryOne, genId } from '../server/utils/db.js';
import { checkAndAdvancePhase } from '../server/services/phaseAdvancement.js';

export const phaseAdvancementSuite = new TestSuite('Phase Advancement Engine & Criteria Logic');

const testUserId = `qa-test-user-${Date.now()}`;
let testPhase1Id = 'phs-01';
let testPhase2Id = 'phs-02';

phaseAdvancementSuite.beforeAll(async () => {
  // Create an isolated QA test user and onboarding record
  await query(
    `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, role, updatedAt)
     VALUES (?, 'QA Advance Tester', ?, 'QA-099', 'fakehash', 'EMPLOYEE', NOW())`,
    [testUserId, `${testUserId}@dev.local`]
  );

  const recordId = genId();
  await query(
    `INSERT INTO OnboardingRecord (id, userId, phaseId, startDate)
     VALUES (?, ?, ?, NOW())`,
    [recordId, testUserId, testPhase1Id]
  );
});

phaseAdvancementSuite.afterAll(async () => {
  // Clean up test artifacts
  await query(`DELETE FROM RequirementSubmission WHERE userId = ?`, [testUserId]);
  await query(`DELETE FROM UserModuleProgress WHERE userId = ?`, [testUserId]);
  await query(`DELETE FROM Meeting WHERE employeeId = ?`, [testUserId]);
  await query(`DELETE FROM Milestone WHERE userId = ?`, [testUserId]);
  await query(`DELETE FROM JournalEntry WHERE userId = ?`, [testUserId]);
  await query(`DELETE FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  await query(`DELETE FROM \`User\` WHERE id = ?`, [testUserId]);
});

phaseAdvancementSuite.test('Initial State: User is in Phase 1 (phs-01)', async () => {
  const record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, testPhase1Id, 'User should start in Phase 1');
  assertEqual(record.completedAt, null, 'User should not be completed');
});

phaseAdvancementSuite.test('Gate Check: checkAndAdvancePhase does NOT advance when criteria unmet', async () => {
  await checkAndAdvancePhase(testUserId);
  const record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, testPhase1Id, 'User must remain in Phase 1 when criteria unmet');
});

phaseAdvancementSuite.test('Advancement: Satisfying Phase 1 criteria (REQUIREMENT_APPROVED) advances to Phase 2', async () => {
  // Add approved submission for req-01 (targetRef of crit-01)
  const subId = genId();
  await query(
    `INSERT INTO RequirementSubmission (id, requirementId, userId, status, filePath, submittedAt, reviewedAt)
     VALUES (?, 'req-01', ?, 'APPROVED', '/uploads/test.pdf', NOW(), NOW())`,
    [subId, testUserId]
  );

  // Trigger phase evaluation
  await checkAndAdvancePhase(testUserId);

  const record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, testPhase2Id, 'User should advance to Phase 2 after satisfying Phase 1 requirement');
});

phaseAdvancementSuite.test('Gate Check: Phase 2 criteria (ORIENTATION meeting completed) gates Phase 3', async () => {
  // Try advancing without meeting -> should stay in Phase 2
  await checkAndAdvancePhase(testUserId);
  let record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, testPhase2Id, 'User must remain in Phase 2');

  // Complete ORIENTATION meeting
  const meetId = genId();
  await query(
    `INSERT INTO Meeting (id, employeeId, supervisorId, meetingType, status, completedAt, scheduledAt)
     VALUES (?, ?, 'usr-sup-01', 'ORIENTATION', 'COMPLETED', NOW(), NOW())`,
    [meetId, testUserId]
  );

  await checkAndAdvancePhase(testUserId);

  record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-03', 'User should advance to Phase 3 after ORIENTATION meeting');
});
