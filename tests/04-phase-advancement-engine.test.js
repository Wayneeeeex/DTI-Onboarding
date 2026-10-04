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
    `INSERT INTO Meeting (id, employeeId, organizerId, meetingType, status, completedAt, scheduledAt)
     VALUES (?, ?, 'usr-sup-01', 'ORIENTATION', 'COMPLETED', NOW(), NOW())`,
    [meetId, testUserId]
  );

  await checkAndAdvancePhase(testUserId);

  record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-03', 'User should advance to Phase 3 after ORIENTATION meeting');
});

phaseAdvancementSuite.test('Phase 3 -> 4 Progression: TARGET_SETTING meeting gates Phase 4', async () => {
  // Unmet check
  const resBefore = await checkAndAdvancePhase(testUserId);
  assert(resBefore.unmet.some(u => u.includes('TARGET_SETTING')), 'Target setting meeting must be unmet');
  let record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-03', 'User must remain in Phase 3');

  // Complete TARGET_SETTING meeting
  const meetId = genId();
  await query(
    `INSERT INTO Meeting (id, employeeId, organizerId, meetingType, status, completedAt, scheduledAt)
     VALUES (?, ?, 'usr-sup-01', 'TARGET_SETTING', 'COMPLETED', NOW(), NOW())`,
    [meetId, testUserId]
  );

  const resAfter = await checkAndAdvancePhase(testUserId);
  assertEqual(resAfter.advanced, true, 'User should advance from Phase 3');
  record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-04', 'User should be in Phase 4 (DISCOVERY)');
});

phaseAdvancementSuite.test('Phase 4 -> 5 Progression: Multi-criteria AND-ed (COACHING_3MO + Journal)', async () => {
  // Unmet check: needs both COACHING_3MO and JOURNAL
  const resBefore = await checkAndAdvancePhase(testUserId);
  assert(resBefore.unmet.some(u => u.includes('COACHING_3MO')), 'COACHING_3MO must be unmet');
  assert(resBefore.unmet.some(u => u.includes('JOURNAL')), 'JOURNAL must be unmet');

  // Partial fulfillment: complete COACHING_3MO meeting ONLY
  const meetId = genId();
  await query(
    `INSERT INTO Meeting (id, employeeId, organizerId, meetingType, status, completedAt, scheduledAt)
     VALUES (?, ?, 'usr-sup-01', 'COACHING_3MO', 'COMPLETED', NOW(), NOW())`,
    [meetId, testUserId]
  );

  const resPartial = await checkAndAdvancePhase(testUserId);
  assertEqual(resPartial.advanced, false, 'User must not advance with only 1 of 2 criteria met');
  let record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-04', 'User must remain in Phase 4');
  assert(resPartial.unmet.some(u => u.includes('JOURNAL')), 'Only JOURNAL should remain unmet');

  // Complete second criterion: submit Journal entry
  const journalId = genId();
  await query(
    `INSERT INTO JournalEntry (id, userId, content, phaseId, createdAt)
     VALUES (?, ?, 'Phase 4 Reflection and Learning', 'phs-04', NOW())`,
    [journalId, testUserId]
  );

  const resFull = await checkAndAdvancePhase(testUserId);
  assertEqual(resFull.advanced, true, 'User should advance after fulfilling all Phase 4 criteria');
  record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-05', 'User should be in Phase 5 (ENGAGEMENT)');
});

phaseAdvancementSuite.test('Phase 5 -> 6 Progression: COACHING_1YR meeting advances to Phase 6 (COMPLETED)', async () => {
  // Unmet check
  const resBefore = await checkAndAdvancePhase(testUserId);
  assert(resBefore.unmet.some(u => u.includes('COACHING_1YR')), 'COACHING_1YR must be unmet');
  let record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-05', 'User must remain in Phase 5');

  // Complete COACHING_1YR meeting
  const meetId = genId();
  await query(
    `INSERT INTO Meeting (id, employeeId, organizerId, meetingType, status, completedAt, scheduledAt)
     VALUES (?, ?, 'usr-sup-01', 'COACHING_1YR', 'COMPLETED', NOW(), NOW())`,
    [meetId, testUserId]
  );

  const resAfter = await checkAndAdvancePhase(testUserId);
  assertEqual(resAfter.advanced, true, 'User should advance to final phase');
  record = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [testUserId]);
  assertEqual(record.phaseId, 'phs-06', 'User should reach Phase 6 (COMPLETED)');
  assert(record.completedAt !== null, 'Onboarding completedAt timestamp must be set');
});

phaseAdvancementSuite.test('Auto-Healing: Employee with missing OnboardingRecord is auto-initialized to Phase 1', async () => {
  const orphanUserId = `qa-orphan-${Date.now()}`;
  await query(
    `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, role, updatedAt)
     VALUES (?, 'QA Orphan User', ?, ?, 'fakehash', 'EMPLOYEE', NOW())`,
    [orphanUserId, `${orphanUserId}@dev.local`, `EMP-${Date.now()}`]
  );

  try {
    // Run checkAndAdvancePhase on a user with NO OnboardingRecord
    const res = await checkAndAdvancePhase(orphanUserId);
    assert(res.phaseId === 'phs-01', 'Auto-heal should place orphan user in Phase 1');
    const createdRecord = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [orphanUserId]);
    assert(createdRecord !== null, 'OnboardingRecord should be created by auto-heal');
    assertEqual(createdRecord.phaseId, 'phs-01');
  } finally {
    await query(`DELETE FROM OnboardingRecord WHERE userId = ?`, [orphanUserId]);
    await query(`DELETE FROM \`User\` WHERE id = ?`, [orphanUserId]);
  }
});

phaseAdvancementSuite.test('Auto-Healing: Employee with null phaseId in OnboardingRecord is auto-healed to Phase 1', async () => {
  const nullPhaseUserId = `qa-nullphase-${Date.now()}`;
  await query(
    `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, role, updatedAt)
     VALUES (?, 'QA Null Phase User', ?, ?, 'fakehash', 'EMPLOYEE', NOW())`,
    [nullPhaseUserId, `${nullPhaseUserId}@dev.local`, `EMP-${Date.now()}`]
  );

  const recId = genId();
  await query(
    `INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived)
     VALUES (?, ?, NULL, NOW(), false)`,
    [recId, nullPhaseUserId]
  );

  try {
    const res = await checkAndAdvancePhase(nullPhaseUserId);
    assert(res.phaseId === 'phs-01', 'Auto-heal should assign Phase 1 to record with null phaseId');
    const updated = await queryOne(`SELECT * FROM OnboardingRecord WHERE id = ?`, [recId]);
    assertEqual(updated.phaseId, 'phs-01');
  } finally {
    await query(`DELETE FROM OnboardingRecord WHERE userId = ?`, [nullPhaseUserId]);
    await query(`DELETE FROM \`User\` WHERE id = ?`, [nullPhaseUserId]);
  }
});

phaseAdvancementSuite.test('Dynamic Criteria: MODULE_COMPLETED and MILESTONE_COMPLETED evaluation', async () => {
  const dynUserId = `qa-dyn-${Date.now()}`;
  const dynPhaseId = `phs-dyn-${Date.now()}`;
  const dynPhaseNextId = `phs-dyn-next-${Date.now()}`;
  const dynCritModId = `crit-dyn-mod-${Date.now()}`;
  const dynCritMsId = `crit-dyn-ms-${Date.now()}`;
  const dynModuleId = 'mod-01';

  try {
    // Create test user
    await query(
      `INSERT INTO \`User\` (id, fullName, email, employeeId, passwordHash, role, updatedAt)
       VALUES (?, 'QA Dynamic User', ?, ?, 'fakehash', 'EMPLOYEE', NOW())`,
      [dynUserId, `${dynUserId}@dev.local`, `EMP-${Date.now()}`]
    );

    // Create 2 test phases with high order numbers to avoid colliding with seed
    await query(
      `INSERT INTO Phase (id, name, \`order\`, description, isArchived) VALUES (?, 'DYN_P1', 98, 'Dynamic Phase 1', false)`,
      [dynPhaseId]
    );
    await query(
      `INSERT INTO Phase (id, name, \`order\`, description, isArchived) VALUES (?, 'DYN_P2', 99, 'Dynamic Phase 2', false)`,
      [dynPhaseNextId]
    );

    // Create criteria: MODULE_COMPLETED and MILESTONE_COMPLETED
    await query(
      `INSERT INTO PhaseCriterion (id, phaseId, type, targetRef, minCount) VALUES (?, ?, 'MODULE_COMPLETED', ?, 1)`,
      [dynCritModId, dynPhaseId, dynModuleId]
    );
    await query(
      `INSERT INTO PhaseCriterion (id, phaseId, type, targetRef, minCount) VALUES (?, ?, 'MILESTONE_COMPLETED', '1ST_WEEK_CHECKIN', 1)`,
      [dynCritMsId, dynPhaseId]
    );

    // Place user in dynPhaseId
    const recId = genId();
    await query(
      `INSERT INTO OnboardingRecord (id, userId, phaseId, startDate, isArchived) VALUES (?, ?, ?, NOW(), false)`,
      [recId, dynUserId, dynPhaseId]
    );

    // 1. Initial evaluation: neither met -> should stay in dynPhaseId
    let evalRes = await checkAndAdvancePhase(dynUserId);
    assertEqual(evalRes.advanced, false);
    assertEqual(evalRes.phaseId, dynPhaseId);
    assertEqual(evalRes.unmet.length, 2);

    // 2. Complete module only -> still unmet milestone
    await query(
      `INSERT INTO UserModuleProgress (id, userId, moduleId, status, completedAt) VALUES (?, ?, ?, 'COMPLETED', NOW())`,
      [genId(), dynUserId, dynModuleId]
    );
    evalRes = await checkAndAdvancePhase(dynUserId);
    assertEqual(evalRes.advanced, false);
    assertEqual(evalRes.unmet.length, 1);
    assert(evalRes.unmet[0].includes('MILESTONE_COMPLETED'));

    // 3. Complete milestone -> both met -> advances to dynPhaseNextId
    await query(
      `INSERT INTO Milestone (id, userId, type, completedAt) VALUES (?, ?, '1ST_WEEK_CHECKIN', NOW())`,
      [genId(), dynUserId]
    );
    evalRes = await checkAndAdvancePhase(dynUserId);
    assertEqual(evalRes.advanced, true);
    assertEqual(evalRes.phaseId, dynPhaseNextId);

    const updatedRec = await queryOne(`SELECT * FROM OnboardingRecord WHERE userId = ?`, [dynUserId]);
    assertEqual(updatedRec.phaseId, dynPhaseNextId);
  } finally {
    await query(`DELETE FROM PhaseCriterion WHERE id IN (?, ?)`, [dynCritModId, dynCritMsId]);
    await query(`DELETE FROM Milestone WHERE userId = ?`, [dynUserId]);
    await query(`DELETE FROM UserModuleProgress WHERE userId = ?`, [dynUserId]);
    await query(`DELETE FROM OnboardingRecord WHERE userId = ?`, [dynUserId]);
    await query(`DELETE FROM Phase WHERE id IN (?, ?)`, [dynPhaseId, dynPhaseNextId]);
    await query(`DELETE FROM \`User\` WHERE id = ?`, [dynUserId]);
  }
});
