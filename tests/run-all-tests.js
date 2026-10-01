import { authSuite } from './01-auth-and-rbac.test.js';
import { employeeSuite } from './02-employee-journey.test.js';
import { requirementsSuite } from './03-requirements-and-supervision.test.js';
import { phaseAdvancementSuite } from './04-phase-advancement-engine.test.js';
import { trainingsAndQaSuite } from './05-quizzes-and-trainings.test.js';
import { stopTestServer } from './test-client.js';

async function main() {
  console.log('====================================================');
  console.log('🛡️  DTI ONBOARDING PORTAL — AUTOMATED QA TEST SUITE');
  console.log('====================================================');

  const startTime = Date.now();
  const suites = [
    authSuite,
    employeeSuite,
    requirementsSuite,
    phaseAdvancementSuite,
    trainingsAndQaSuite
  ];

  let totalPassed = 0;
  let totalFailed = 0;

  for (const suite of suites) {
    const res = await suite.run();
    totalPassed += res.passed;
    totalFailed += res.failed;
  }

  await stopTestServer();

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log('\n====================================================');
  console.log(`🏁 QA EXECUTION COMPLETE in ${totalTime}s`);
  console.log(`   ✔ Passed: ${totalPassed}`);
  console.log(`   ✖ Failed: ${totalFailed}`);
  console.log(`   📊 Total:  ${totalPassed + totalFailed}`);
  console.log('====================================================');

  if (totalFailed > 0) {
    console.error('\n❌ QA Status: FAILED — Attention required on failing assertions.');
    process.exit(1);
  } else {
    console.log('\n✅ QA Status: PASSED — All quality gates and flows verified.');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
