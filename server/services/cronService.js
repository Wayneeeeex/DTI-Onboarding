import { query, genId } from '../utils/db.js';
import { sendMilestoneReminderEmail } from './emailService.js';

/**
 * Checks employees whose onboarding is incomplete and sends reminders
 * at 1 Month, 3 Months, 6 Months, and 1 Year post-orientation.
 */
export async function checkMilestoneReminders() {
  try {
    const employees = await query(`
      SELECT 
        u.id, u.email, u.fullName, 
        r.startDate, r.completedAt
      FROM User u
      JOIN OnboardingRecord r ON r.userId = u.id
      WHERE u.role = 'EMPLOYEE'
        AND r.completedAt IS NULL
        AND r.startDate IS NOT NULL
        AND r.isArchived = 0
    `);

    const now = Date.now();

    for (const emp of employees) {
      const orientationTime = new Date(emp.startDate).getTime();
      if (isNaN(orientationTime)) continue;

      const daysElapsed = Math.floor((now - orientationTime) / (1000 * 60 * 60 * 24));

      const checkpoints = [
        { type: 'IDLE_REMINDER_1_YEAR', minDays: 365, label: '1 Year Post-Orientation' },
        { type: 'IDLE_REMINDER_6_MONTHS', minDays: 180, label: '6 Months Post-Orientation' },
        { type: 'IDLE_REMINDER_3_MONTHS', minDays: 90, label: '3 Months Post-Orientation' },
        { type: 'IDLE_REMINDER_1_MONTH', minDays: 30, label: '1 Month Post-Orientation' }
      ];

      for (const cp of checkpoints) {
        if (daysElapsed >= cp.minDays) {
          // Check if this checkpoint reminder has already been dispatched
          const sent = await query(
            `SELECT id, lastReminderSentAt FROM Milestone WHERE userId = ? AND type = ?`,
            [emp.id, cp.type]
          );

          if (!sent || sent.length === 0 || !sent[0].lastReminderSentAt) {
            console.log(`[CronService] Sending ${cp.label} reminder to ${emp.email}`);
            await sendMilestoneReminderEmail({
              to: emp.email,
              employeeName: emp.fullName,
              milestoneLabel: cp.label,
              orientationDate: emp.startDate
            });

            if (sent && sent.length > 0) {
              await query(
                `UPDATE Milestone SET lastReminderSentAt = NOW() WHERE id = ?`,
                [sent[0].id]
              );
            } else {
              await query(
                `INSERT INTO Milestone (id, userId, type, lastReminderSentAt) VALUES (?, ?, ?, NOW())`,
                [genId(), emp.id, cp.type]
              );
            }
          }
          // Only process the highest eligible checkpoint per cycle
          break;
        }
      }
    }
  } catch (err) {
    console.error('[CronService] Error running milestone reminder checks:', err.message);
  }
}

export function initCronJobs() {
  console.log('[CronService] Initializing automated onboarding milestone reminder scheduler...');
  // Run initial check 15 seconds after server startup
  setTimeout(() => {
    checkMilestoneReminders();
  }, 15000);

  // Run recurring check every 24 hours
  setInterval(() => {
    checkMilestoneReminders();
  }, 24 * 60 * 60 * 1000);
}
