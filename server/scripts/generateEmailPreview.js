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

// Intercept emails to capture HTML for preview
const capturedEmails = [];
const originalConsole = console.log;

// Render preview bundle
const welcomeHtml = `
<div style="margin-bottom: 40px;">
  <div style="background: #0b3658; color: #fff; padding: 10px 16px; border-radius: 8px 8px 0 0; font-weight: bold; font-family: sans-serif;">
    1. Welcome Email (Immediate upon Account Creation)
  </div>
  <iframe srcdoc="${escapeHtml(renderTemplate1())}" style="width: 100%; height: 600px; border: 1px solid #cbd5e1; border-top: none; border-radius: 0 0 8px 8px;"></iframe>
</div>

<div style="margin-bottom: 40px;">
  <div style="background: #0b3658; color: #fff; padding: 10px 16px; border-radius: 8px 8px 0 0; font-weight: bold; font-family: sans-serif;">
    2. Document Decision Email — Approved
  </div>
  <iframe srcdoc="${escapeHtml(renderTemplate2(true))}" style="width: 100%; height: 500px; border: 1px solid #cbd5e1; border-top: none; border-radius: 0 0 8px 8px;"></iframe>
</div>

<div style="margin-bottom: 40px;">
  <div style="background: #b91c1c; color: #fff; padding: 10px 16px; border-radius: 8px 8px 0 0; font-weight: bold; font-family: sans-serif;">
    3. Document Decision Email — Disapproved with Admin Remarks
  </div>
  <iframe srcdoc="${escapeHtml(renderTemplate2(false))}" style="width: 100%; height: 620px; border: 1px solid #cbd5e1; border-top: none; border-radius: 0 0 8px 8px;"></iframe>
</div>

<div style="margin-bottom: 40px;">
  <div style="background: #059669; color: #fff; padding: 10px 16px; border-radius: 8px 8px 0 0; font-weight: bold; font-family: sans-serif;">
    4. Certificate of Completion Card (100% Milestone)
  </div>
  <iframe srcdoc="${escapeHtml(renderTemplate3())}" style="width: 100%; height: 640px; border: 1px solid #cbd5e1; border-top: none; border-radius: 0 0 8px 8px;"></iframe>
</div>

<div style="margin-bottom: 40px;">
  <div style="background: #4338ca; color: #fff; padding: 10px 16px; border-radius: 8px 8px 0 0; font-weight: bold; font-family: sans-serif;">
    5. Idle Account Milestone Reminder (1mo, 3mo, 6mo, 1yr post-orientation)
  </div>
  <iframe srcdoc="${escapeHtml(renderTemplate4())}" style="width: 100%; height: 560px; border: 1px solid #cbd5e1; border-top: none; border-radius: 0 0 8px 8px;"></iframe>
</div>
`;

function escapeHtml(str) {
  return str.replace(/"/g, '&quot;');
}

function wrapLayout(title, content) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${title}</title><style>body{margin:0;padding:0;background-color:#f4f8fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;}.container{max-width:600px;margin:30px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(11,54,88,0.08);border:1px solid #e2e8f0;}.header{background:linear-gradient(135deg,#051427 0%,#0a2540 50%,#07192e 100%);padding:32px 28px;text-align:center;color:#ffffff;}.header-sub{font-size:11px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#4e9ad9;margin-bottom:6px;}.header-title{font-size:20px;font-weight:800;margin:0;color:#ffffff;}.body{padding:32px 28px;}.footer{background:#f8fafc;padding:20px 28px;text-align:center;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;}.card{background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:20px;margin:20px 0;}.card-title{font-size:14px;font-weight:700;color:#0b3658;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.05em;}.btn{display:inline-block;background:#0b3658;color:#ffffff!important;padding:12px 28px;border-radius:10px;font-weight:700;text-decoration:none;margin-top:16px;font-size:14px;}.disclaimer{font-style:italic;color:#94a3b8;font-size:11px;margin-top:24px;}</style></head><body><div class="container"><div class="header"><div class="header-sub">Republic of the Philippines</div><div class="header-title">Department of Trade and Industry Region 11</div></div><div class="body">${content}</div><div class="footer"><div>Mintrade Bldg., Monteverde-Sales Sts., Davao City</div><div style="margin-top:6px;">© 2026 Department of Trade and Industry - Region XI. All rights reserved.</div><div class="disclaimer">This is a system generated email. Please do not reply to this email.</div></div></div></body></html>`;
}

function renderTemplate1() {
  return wrapLayout('Onboarding Account Details', `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear Juan Dela Cruz,</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      Welcome to DTI 11! Your onboarding account has been created. Please see your account details below:
    </p>
    <div class="card">
      <div class="card-title">Account Credentials</div>
      <div style="font-size: 14px; line-height: 1.8; color: #1e293b;">
        <div><strong>Username:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">juan.delacruz</code></div>
        <div><strong>Temporary Password:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">TempPass2026!</code></div>
        <div><strong>Access Link:</strong> <a href="http://localhost:3000" style="color: #4e9ad9;">http://localhost:3000</a></div>
      </div>
    </div>
    <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 6px; margin: 20px 0; font-size: 13px; color: #92400e;">
      <strong>Security Notice:</strong> Please log in and change your temporary password upon your first access.
    </div>
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://localhost:3000" class="btn">Log In to Onboarding Portal</a>
    </div>
    <p style="font-size: 13px; line-height: 1.6; color: #475569; margin-top: 24px;">
      For any concerns or assistance, please contact the RO FAD-HR Team, your onboarding agent who will help and assist you throughout your journey with DTI 11. Thank you and welcome to the team!
    </p>
  `);
}

function renderTemplate2(approved) {
  return wrapLayout(`Status of Submission`, `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear Juan Dela Cruz,</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      Your submission for <strong>${approved ? 'Oath of Office' : 'Personal Data Sheet (PDS)'}</strong> has been reviewed by the HR Onboarding Administrator.
    </p>
    <div style="background: ${approved ? '#ecfdf5' : '#fef2f2'}; border: 1px solid ${approved ? '#10b981' : '#ef4444'}; border-radius: 12px; padding: 18px; margin: 20px 0; text-align: center;">
      <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">Decision Status</div>
      <div style="font-size: 20px; font-weight: 800; color: ${approved ? '#10b981' : '#ef4444'};">${approved ? 'Approved' : 'Disapproved'}</div>
    </div>
    ${!approved ? `
      <div class="card" style="border-left: 4px solid #ef4444;">
        <div class="card-title" style="color: #b91c1c;">Admin Remarks / Feedback</div>
        <div style="font-size: 13px; color: #334155; line-height: 1.6;">Page 3 is missing signature and thumbmark. Please attach page 3 and re-submit.</div>
      </div>
      <p style="font-size: 13px; color: #475569;">
        Please review the remarks above, make any required adjustments, and re-submit your document through your onboarding portal.
      </p>
    ` : ''}
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://localhost:3000" class="btn">View Onboarding Dashboard</a>
    </div>
  `);
}

function renderTemplate3() {
  return wrapLayout(`Certification of Completion`, `
    <div style="text-align: center; padding: 10px 0;">
      <div style="font-size: 32px; margin-bottom: 8px;">🎓</div>
      <h2 style="font-size: 22px; font-weight: 800; color: #0b3658; margin: 0 0 8px;">Congratulations, Juan Dela Cruz!</h2>
      <div style="font-size: 14px; font-weight: 600; color: #10b981; margin-bottom: 20px;">
        100% Onboarding Program Completion Milestone Reached
      </div>
    </div>
    <div style="background: linear-gradient(135deg, #f0fdf4 0%, #e0f2fe 100%); border: 2px solid #38bdf8; border-radius: 16px; padding: 24px; text-align: center; margin: 16px 0;">
      <div style="font-size: 12px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #0284c7; margin-bottom: 8px;">
        Certificate of Onboarding Completion
      </div>
      <div style="font-size: 18px; font-weight: 800; color: #0f172a; margin-bottom: 12px;">
        Juan Dela Cruz
      </div>
      <p style="font-size: 13px; color: #334155; line-height: 1.7; margin: 0 auto; max-width: 480px;">
        In recognition of successfully completing all phases, instructional modules, and foundational requirements of the DTI Region 11 Employee Onboarding Program.
      </p>
      <div style="margin-top: 18px; padding-top: 14px; border-top: 1px dashed #94a3b8; font-size: 12px; font-style: italic; color: #0369a1; font-weight: 700;">
        "Serbisyong Higit pa sa Inaasahan" — Upholding DTI Core Values: Integrity, Competence, and Passion for Service.
      </div>
    </div>
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://localhost:3000/feedback" class="btn" style="background: #10b981;">Complete Employee Feedback Survey</a>
    </div>
  `);
}

function renderTemplate4() {
  return wrapLayout(`Milestone Reminder`, `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear Juan Dela Cruz,</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      This is a friendly reminder regarding your onboarding milestones at <strong>DTI Region 11</strong>.
    </p>
    <div class="card">
      <div class="card-title">Milestone Checkpoint: 3 Months Post-Orientation Checkpoint</div>
      <div style="font-size: 13px; line-height: 1.7; color: #334155;">
        <div><strong>Orientation Date:</strong> July 1, 2026</div>
        <div><strong>Status:</strong> Incomplete Tasks Remaining</div>
      </div>
    </div>
    <div style="text-align: center; margin: 24px 0;">
      <a href="http://localhost:3000" class="btn">Resume Onboarding</a>
    </div>
  `);
}

const fullDocument = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>DTI Region 11 — Email Notification Templates Preview</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #e2e8f0; margin: 0; padding: 24px; }
    .page-header { max-width: 800px; margin: 0 auto 30px; text-align: center; }
    .page-title { font-size: 26px; font-weight: 800; color: #0b3658; }
    .page-sub { font-size: 14px; color: #475569; margin-top: 6px; }
    .content-wrap { max-width: 800px; margin: 0 auto; }
  </style>
</head>
<body>
  <div class="page-header">
    <div class="page-title">DTI Region 11 Email Notification Preview Gallery</div>
    <div class="page-sub">Sender: <strong>dti11.hrunit@gmail.com</strong> | Responsive HTML Card Layouts</div>
  </div>
  <div class="content-wrap">
    ${welcomeHtml}
  </div>
</body>
</html>`;

const outPath = path.join(process.cwd(), 'email_previews.html');
fs.writeFileSync(outPath, fullDocument, 'utf-8');
console.log(`\n✅ Generated Visual Email Preview file at:`);
console.log(`   ${outPath}`);
console.log(`   Open this file in your browser to view all 5 responsive email cards!\n`);
