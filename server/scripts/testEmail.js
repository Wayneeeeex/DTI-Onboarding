import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { 
  sendWelcomeEmail, 
  sendDocumentDecisionEmail, 
  sendCompletionCertificateEmail, 
  sendMilestoneReminderEmail 
} from '../services/emailService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runTest() {
  const targetEmail = process.argv[2] || process.env.TEST_EMAIL || 'employee@dev.local';
  console.log(`\n======================================================`);
  console.log(`📧 DTI 11 EMAIL NOTIFICATION TEST RUNNER`);
  console.log(`======================================================`);
  console.log(`Recipient Target: ${targetEmail}`);
  console.log(`SMTP_USER:        ${process.env.SMTP_USER || '(Not set)'}`);
  console.log(`SMTP_PASS:        ${process.env.SMTP_PASS ? '******** (Configured)' : '(Empty - Running in Mock Mode)'}`);
  console.log(`======================================================\n`);

  console.log('1. Testing Welcome Email dispatch...');
  const res1 = await sendWelcomeEmail({
    to: targetEmail,
    employeeName: 'Maria Santos',
    username: 'maria.santos',
    password: 'TempPassword2026!',
    systemUrl: process.env.SYSTEM_URL || 'http://localhost:3000'
  });
  console.log('   Result:', res1);

  console.log('\n2. Testing Document Verification (Approved) Email dispatch...');
  const res2 = await sendDocumentDecisionEmail({
    to: targetEmail,
    employeeName: 'Maria Santos',
    documentName: 'Oath of Office',
    status: 'APPROVED',
    remarks: 'Document is complete and verified with original seal.',
    systemUrl: process.env.SYSTEM_URL || 'http://localhost:3000'
  });
  console.log('   Result:', res2);

  console.log('\n3. Testing Document Verification (Disapproved) Email dispatch...');
  const res3 = await sendDocumentDecisionEmail({
    to: targetEmail,
    employeeName: 'Maria Santos',
    documentName: 'Personal Data Sheet (PDS)',
    status: 'DISAPPROVED',
    remarks: 'Page 3 is missing signature and thumbmark. Please attach page 3 and re-submit.',
    systemUrl: process.env.SYSTEM_URL || 'http://localhost:3000'
  });
  console.log('   Result:', res3);

  console.log('\n4. Testing Certificate of Completion Email dispatch...');
  const res4 = await sendCompletionCertificateEmail({
    to: targetEmail,
    employeeName: 'Maria Santos',
    feedbackUrl: `${process.env.SYSTEM_URL || 'http://localhost:3000'}/feedback`
  });
  console.log('   Result:', res4);

  console.log('\n5. Testing 3-Month Idle Milestone Reminder Email dispatch...');
  const res5 = await sendMilestoneReminderEmail({
    to: targetEmail,
    employeeName: 'Maria Santos',
    milestoneLabel: '3 Months Post-Orientation Checkpoint',
    orientationDate: '2026-07-01',
    systemUrl: process.env.SYSTEM_URL || 'http://localhost:3000'
  });
  console.log('   Result:', res5);

  console.log(`\n======================================================`);
  console.log(`✅ All 5 email test scenarios executed successfully!`);
  if (!process.env.SMTP_PASS) {
    console.log(`ℹ️  Note: Because SMTP_PASS is empty in .env, emails were safely logged`);
    console.log(`   above without errors. To send live emails to your inbox:`);
    console.log(`   1. Generate a Google App Password (not your normal password).`);
    console.log(`   2. Set SMTP_PASS="your-16-char-app-password" in .env.`);
    console.log(`   3. Run: npm install nodemailer (if not already installed).`);
    console.log(`   4. Run: node server/scripts/testEmail.js your-email@gmail.com`);
  }
  console.log(`======================================================\n`);
}

runTest().catch(console.error);
