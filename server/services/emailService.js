import 'dotenv/config';

/**
 * DTI Region 11 Onboarding - Email Notification Service
 * Sender: dti11.hrunit@gmail.com
 * 
 * Supports both real Nodemailer SMTP dispatch (when configured)
 * and safe fallback logging so the application runs without external dependencies.
 */

const DEFAULT_SENDER = process.env.SMTP_FROM || 'DTI 11 HR Unit <dti11.hrunit@gmail.com>';
const SYSTEM_URL = process.env.SYSTEM_URL || process.env.VITE_APP_URL || 'http://localhost:3000';

let transporter = null;

async function getTransporter() {
  if (transporter) return transporter;
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    // Surface this once at boot rather than silently mocking every send.
    if (!getTransporter.warnedNoConfig) {
      getTransporter.warnedNoConfig = true;
      console.warn('[EmailService] SMTP_USER / SMTP_PASS not set — emails will be logged instead of sent. See docs for required env vars.');
    }
    return null;
  }

  try {
    const nodemailer = await import('nodemailer');
    const port = parseInt(process.env.SMTP_PORT || '465', 10);
    // Implicit TLS on 465, STARTTLS on 587/25. SMTP_SECURE overrides when set;
    // the previous `=== 'true' || true` always evaluated to true, which broke
    // STARTTLS ports.
    const secure = process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
    transporter = nodemailer.default.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS.replace(/\s+/g, '')
      }
    });
    return transporter;
  } catch (err) {
    console.warn('[EmailService] Nodemailer not installed or failed to initialize, using console dispatcher:', err.message);
    return null;
  }
}

/**
 * Base email layout wrapper with DTI 11 branding and styling
 */
function wrapHtmlLayout(title, contentHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { margin: 0; padding: 0; background-color: #f4f8fb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; }
    .container { max-width: 600px; margin: 30px auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(11, 54, 88, 0.08); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #051427 0%, #0a2540 50%, #07192e 100%); padding: 32px 28px; text-align: center; color: #ffffff; }
    .header-sub { font-size: 11px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; color: #4e9ad9; margin-bottom: 6px; }
    .header-title { font-size: 20px; font-weight: 800; margin: 0; color: #ffffff; }
    .body { padding: 32px 28px; }
    .footer { background: #f8fafc; padding: 20px 28px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; }
    .card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; margin: 20px 0; }
    .card-title { font-size: 14px; font-weight: 700; color: #0b3658; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em; }
    .btn { display: inline-block; background: #0b3658; color: #ffffff !important; padding: 12px 28px; border-radius: 10px; font-weight: 700; text-decoration: none; margin-top: 16px; font-size: 14px; }
    .disclaimer { font-style: italic; color: #94a3b8; font-size: 11px; margin-top: 24px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="header-sub">Republic of the Philippines</div>
      <div class="header-title">Department of Trade and Industry Region 11</div>
    </div>
    <div class="body">
      ${contentHtml}
    </div>
    <div class="footer">
      <div>Mintrade Bldg., Monteverde-Sales Sts., Davao City</div>
      <div style="margin-top: 6px;">© 2026 Department of Trade and Industry - Region XI. All rights reserved.</div>
      <div class="disclaimer">This is a system generated email. Please do not reply to this email.</div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Universal safe send helper
 */
async function sendMail({ to, subject, html, text }) {
  if (!to) {
    console.warn('[EmailService] Attempted to send email with no recipient');
    return { success: false, error: 'No recipient' };
  }

  const transport = await getTransporter();
  if (transport) {
    try {
      const info = await transport.sendMail({
        from: DEFAULT_SENDER,
        to,
        subject,
        html,
        text
      });
      console.log(`[EmailService] Dispatched email to ${to}: ${subject} (id: ${info.messageId})`);
      return { success: true, messageId: info.messageId };
    } catch (err) {
      console.error(`[EmailService] Error sending email to ${to}:`, err.message);
      return { success: false, error: err.message };
    }
  } else {
    console.log(`[EmailService MOCK] [To: ${to}] [Subject: ${subject}]`);
    return { success: true, mocked: true };
  }
}

/**
 * 2.1 Account Creation Welcome Email
 */
function escapeEmailHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

export async function sendWelcomeEmail({ to, employeeName, username, password, systemUrl = SYSTEM_URL }) {
  const subject = 'Onboarding Account Details';
  // Reviewed PDF text is still untrusted content, not email markup.
  const nameHtml = escapeEmailHtml(employeeName || 'Employee');
  const usernameHtml = escapeEmailHtml(username || to);
  const passwordHtml = escapeEmailHtml(password);
  const systemUrlHtml = escapeEmailHtml(systemUrl);
  const content = `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear ${nameHtml},</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      Welcome to DTI 11! Your onboarding account has been created. Please see your account details below:
    </p>

    <div class="card">
      <div class="card-title">Account Credentials</div>
      <div style="font-size: 14px; line-height: 1.8; color: #1e293b;">
        <div><strong>Username:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${usernameHtml}</code></div>
        <div><strong>Temporary Password:</strong> <code style="background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">${passwordHtml}</code></div>
        <div><strong>Access Link:</strong> <a href="${systemUrlHtml}" style="color: #4e9ad9; word-break: break-all;">${systemUrlHtml}</a></div>
      </div>
    </div>

    <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 6px; margin: 20px 0; font-size: 13px; color: #92400e;">
      <strong>Security Notice:</strong> Please log in and change your temporary password upon your first access.
    </div>

    <div style="text-align: center; margin: 24px 0;">
      <a href="${systemUrlHtml}" class="btn">Log In to Onboarding Portal</a>
    </div>

    <p style="font-size: 13px; line-height: 1.6; color: #475569; margin-top: 24px;">
      For any concerns or assistance, please contact the RO FAD-HR Team, your onboarding agent who will help and assist you throughout your journey with DTI 11. Thank you and welcome to the team!
    </p>
  `;

  return sendMail({
    to,
    subject,
    html: wrapHtmlLayout(subject, content),
    text: `Welcome to DTI 11! Your onboarding account has been created.\nUsername: ${username || to}\nTemporary Password: ${password}\nAccess Link: ${systemUrl}\nPlease log in and change your password.`
  });
}

/**
 * 2.2 Document Verification Decision Email
 */
export async function sendDocumentDecisionEmail({ to, employeeName, documentName, status, remarks, systemUrl = SYSTEM_URL }) {
  const isApproved = status === 'APPROVED';
  const subject = `Status of Submission of ${documentName || 'Document'}`;
  const statusColor = isApproved ? '#10b981' : '#ef4444';
  const statusBg = isApproved ? '#ecfdf5' : '#fef2f2';
  const statusText = isApproved ? 'Approved' : 'Disapproved';

  const content = `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear ${employeeName || 'Employee'},</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      Your submission for <strong>${documentName || 'your required document'}</strong> has been reviewed by the HR Onboarding Administrator.
    </p>

    <div style="background: ${statusBg}; border: 1px solid ${statusColor}; border-radius: 12px; padding: 18px; margin: 20px 0; text-align: center;">
      <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 4px;">Decision Status</div>
      <div style="font-size: 20px; font-weight: 800; color: ${statusColor};">${statusText}</div>
    </div>

    ${!isApproved && remarks ? `
      <div class="card" style="border-left: 4px solid #ef4444;">
        <div class="card-title" style="color: #b91c1c;">Admin Remarks / Feedback</div>
        <div style="font-size: 13px; color: #334155; line-height: 1.6;">${remarks}</div>
      </div>
      <p style="font-size: 13px; color: #475569;">
        Please review the remarks above, make any required adjustments, and re-submit your document through your onboarding portal.
      </p>
    ` : ''}

    <div style="text-align: center; margin: 24px 0;">
      <a href="${systemUrl}" class="btn">View Onboarding Dashboard</a>
    </div>

    <p style="font-size: 13px; line-height: 1.6; color: #475569;">
      For any concerns or assistance, please contact the RO FAD-HR Team.
    </p>
  `;

  return sendMail({
    to,
    subject,
    html: wrapHtmlLayout(subject, content),
    text: `Status of Submission of ${documentName}: ${statusText}\n${remarks ? `Remarks: ${remarks}\n` : ''}View portal: ${systemUrl}`
  });
}

/**
 * 2.3 Certificate of Completion Card
 */
export async function sendCompletionCertificateEmail({ to, employeeName, feedbackUrl }) {
  const subject = 'Certification of Completion - DTI 11 Onboarding Program';
  const surveyUrl = feedbackUrl || `${SYSTEM_URL}/feedback`;

  const content = `
    <div style="text-align: center; padding: 10px 0;">
      <div style="font-size: 32px; margin-bottom: 8px;">🎓</div>
      <h2 style="font-size: 22px; font-weight: 800; color: #0b3658; margin: 0 0 8px;">Congratulations, ${employeeName || 'DTI Colleague'}!</h2>
      <div style="font-size: 14px; font-weight: 600; color: #10b981; margin-bottom: 20px;">
        100% Onboarding Program Completion Milestone Reached
      </div>
    </div>

    <div style="background: linear-gradient(135deg, #f0fdf4 0%, #e0f2fe 100%); border: 2px solid #38bdf8; border-radius: 16px; padding: 24px; text-align: center; margin: 16px 0;">
      <div style="font-size: 12px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #0284c7; margin-bottom: 8px;">
        Certificate of Onboarding Completion
      </div>
      <div style="font-size: 18px; font-weight: 800; color: #0f172a; margin-bottom: 12px;">
        ${employeeName}
      </div>
      <p style="font-size: 13px; color: #334155; line-height: 1.7; margin: 0 auto; max-width: 480px;">
        In recognition of successfully completing all phases, instructional modules, and foundational requirements of the DTI Region 11 Employee Onboarding Program.
      </p>
      <div style="margin-top: 18px; padding-top: 14px; border-top: 1px dashed #94a3b8; font-size: 12px; font-style: italic; color: #0369a1; font-weight: 700;">
        "Serbisyong Higit pa sa Inaasahan" — Upholding DTI Core Values: Integrity, Competence, and Passion for Service.
      </div>
    </div>

    <p style="font-size: 14px; line-height: 1.6; color: #334155; margin-top: 24px;">
      As you formally transition into full service within DTI Region 11, your feedback is invaluable in helping us continually elevate our onboarding experience for future employees.
    </p>

    <div style="text-align: center; margin: 24px 0;">
      <a href="${surveyUrl}" class="btn" style="background: #10b981;">Complete Employee Feedback Survey</a>
    </div>

    <p style="font-size: 12px; text-align: center; color: #64748b;">
      Survey link: <a href="${surveyUrl}" style="color: #0284c7;">${surveyUrl}</a>
    </p>
  `;

  return sendMail({
    to,
    subject,
    html: wrapHtmlLayout(subject, content),
    text: `Congratulations ${employeeName}! You have achieved 100% Onboarding Program Completion.\nSerbisyong Higit pa sa Inaasahan.\nPlease complete the feedback survey: ${surveyUrl}`
  });
}

/**
 * 2.4 Idle Account Automated Milestone Reminders
 */
export async function sendMilestoneReminderEmail({ to, employeeName, milestoneLabel, orientationDate, systemUrl = SYSTEM_URL }) {
  const subject = 'Reminder: Your DTI 11 Onboarding Journey Awaits';

  const content = `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear ${employeeName || 'Employee'},</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      This is a friendly reminder regarding your onboarding milestones at <strong>DTI Region 11</strong>.
    </p>

    <div class="card">
      <div class="card-title">Milestone Checkpoint: ${milestoneLabel}</div>
      <div style="font-size: 13px; line-height: 1.7; color: #334155;">
        <div><strong>Orientation Date:</strong> ${orientationDate ? new Date(orientationDate).toLocaleDateString() : 'Recorded'}</div>
        <div><strong>Status:</strong> Incomplete Tasks Remaining</div>
      </div>
    </div>

    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      To ensure seamless integration and timely compliance with regional service requirements, please log in to review and complete your pending checklist modules, requirements, and scheduled coaching sessions.
    </p>

    <div style="text-align: center; margin: 24px 0;">
      <a href="${systemUrl}" class="btn">Resume Onboarding</a>
    </div>

    <p style="font-size: 13px; line-height: 1.6; color: #475569; margin-top: 24px;">
      If you need any guidance or have questions about pending items, your supervisor and the RO FAD-HR Team are ready to assist you.
    </p>
  `;

  return sendMail({
    to,
    subject,
    html: wrapHtmlLayout(subject, content),
    text: `Reminder: Your DTI 11 Onboarding Journey Awaits (${milestoneLabel}). Please log in to complete your pending tasks: ${systemUrl}`
  });
}

/**
 * 2FA Email OTP Dispatch
 */
export async function sendTwoFactorOtpEmail({ to, fullName, code, systemUrl = SYSTEM_URL }) {
  const subject = `Your DTI 11 Login Verification Code: ${code}`;
  const content = `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Hello ${fullName || 'Colleague'},</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      A sign-in attempt was initiated for your DTI 11 Onboarding account. Please use the following 6-digit verification code to complete your login:
    </p>

    <div style="background: #f1f5f9; border: 2px dashed #4e9ad9; border-radius: 14px; padding: 24px; text-align: center; margin: 24px 0;">
      <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #64748b; margin-bottom: 8px;">
        Security Verification Code
      </div>
      <div style="font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #0b3658; font-family: monospace;">
        ${code}
      </div>
      <div style="font-size: 12px; color: #94a3b8; margin-top: 8px;">
        Valid for 10 minutes • Do not share this code with anyone
      </div>
    </div>

    <p style="font-size: 13px; line-height: 1.6; color: #64748b;">
      If you did not initiate this verification code request, please ignore this email or notify your system administrator immediately.
    </p>
  `;

  console.log(`[2FA OTP NOTIFICATION] 🔐 Security code for ${to}: ${code}`);
  return await sendMail({
    to,
    subject,
    html: wrapHtmlLayout('DTI 11 Login Verification Code', content),
    text: `Your DTI 11 Login Verification Code is: ${code}. This code is valid for 10 minutes.`
  });
}

/**
 * 2.5 Scheduled Meeting / Milestone Notification Email
 */
export async function sendMeetingScheduledEmail({ to, employeeName, meetingTypeLabel, scheduledAt, supervisorName, systemUrl = SYSTEM_URL }) {
  const formattedDate = new Date(scheduledAt).toLocaleString('en-US', {
    dateStyle: 'full',
    timeStyle: 'short'
  });
  const subject = `Scheduled Meeting: ${meetingTypeLabel || 'Coaching Session'}`;
  const content = `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear ${employeeName || 'Employee'},</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      A new meeting / coaching session has been scheduled for you by <strong>${supervisorName || 'your supervisor'}</strong>.
    </p>

    <div class="card" style="border-left: 4px solid #4e9ad9;">
      <div class="card-title" style="color: #0b3658;">Session Details</div>
      <div style="font-size: 14px; line-height: 1.8; color: #1e293b;">
        <div><strong>Session Type:</strong> ${meetingTypeLabel || 'Coaching Session'}</div>
        <div><strong>Date & Time:</strong> ${formattedDate}</div>
        <div><strong>Supervisor / Organizer:</strong> ${supervisorName || 'HR / Supervisor'}</div>
      </div>
    </div>

    <p style="font-size: 13px; line-height: 1.6; color: #475569;">
      Please ensure you are prepared with your onboarding questions, target setting materials, or milestone progress updates.
    </p>

    <div style="text-align: center; margin: 24px 0;">
      <a href="${systemUrl}" class="btn">Open Onboarding Portal</a>
    </div>
  `;

  return sendMail({
    to,
    subject,
    html: wrapHtmlLayout(subject, content),
    text: `Scheduled Meeting: ${meetingTypeLabel}\nDate & Time: ${formattedDate}\nSupervisor: ${supervisorName}\nOpen portal: ${systemUrl}`
  });
}

/**
 * 2.6 Postponed / Rescheduled Meeting Notification Email
 */
export async function sendMeetingPostponedEmail({ to, employeeName, meetingTypeLabel, scheduledAt, supervisorName, systemUrl = SYSTEM_URL }) {
  const formattedDate = new Date(scheduledAt).toLocaleString('en-US', {
    dateStyle: 'full',
    timeStyle: 'short'
  });
  const subject = `Rescheduled Meeting: ${meetingTypeLabel || 'Coaching Session'}`;
  const content = `
    <h2 style="font-size: 18px; color: #0b3658; margin-top: 0;">Dear ${employeeName || 'Employee'},</h2>
    <p style="font-size: 14px; line-height: 1.6; color: #334155;">
      Your upcoming session (<strong>${meetingTypeLabel || 'Coaching Session'}</strong>) has been rescheduled to a new date and time.
    </p>

    <div class="card" style="border-left: 4px solid #f59e0b;">
      <div class="card-title" style="color: #92400e;">New Schedule</div>
      <div style="font-size: 14px; line-height: 1.8; color: #1e293b;">
        <div><strong>Session Type:</strong> ${meetingTypeLabel || 'Coaching Session'}</div>
        <div><strong>New Date & Time:</strong> ${formattedDate}</div>
        <div><strong>Supervisor / Organizer:</strong> ${supervisorName || 'HR / Supervisor'}</div>
      </div>
    </div>

    <div style="text-align: center; margin: 24px 0;">
      <a href="${systemUrl}" class="btn">View Updated Schedule</a>
    </div>
  `;

  return sendMail({
    to,
    subject,
    html: wrapHtmlLayout(subject, content),
    text: `Rescheduled Meeting: ${meetingTypeLabel}\nNew Date & Time: ${formattedDate}\nSupervisor: ${supervisorName}\nOpen portal: ${systemUrl}`
  });
}


