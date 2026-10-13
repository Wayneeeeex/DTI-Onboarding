-- Migration 008: backfill UserSettings for every existing account
-- Date: 2026-10-12
-- Why: UserSettings rows were only created lazily, when a user explicitly
--   saved a toggle in the Settings panel. Most accounts therefore had NO row,
--   so every reader (getSettings, getMe, the login 2FA check) had to guess
--   defaults. The code now self-heals via ensureUserSettings(), but existing
--   rows need backfilling so the Settings panel is backed by a real record
--   from the first page load.
--
-- Run on EVERY database (dev + NAS). No migration runner - apply manually:
--   mysql -h <host> -u <user> -p <database> < 008-backfill-user-settings.sql
--
-- Verify (should return 0 after running):
--   SELECT u.id, u.email FROM `User` u
--     LEFT JOIN UserSettings s ON s.userId = u.id
--    WHERE s.id IS NULL;
--
-- Roll back: DELETE FROM `UserSettings` WHERE userId IN (users created by this
--   backfill, i.e. rows whose emailNotifications/darkMode are still default).

-- INSERT IGNORE is safe to re-run thanks to UNIQUE INDEX UserSettings_userId_key.
-- Defaults mirror schema.sql / migrations/007: email notifications on,
-- dark mode off, Asia/Manila, 2FA on.
INSERT IGNORE INTO `UserSettings` (`id`, `userId`, `emailNotifications`, `darkMode`, `timezone`, `twoFactorEnabled`)
SELECT UUID(), u.`id`, 1, 0, 'Asia/Manila', 1
  FROM `User` u
  LEFT JOIN `UserSettings` s ON s.`userId` = u.`id`
 WHERE s.`id` IS NULL;