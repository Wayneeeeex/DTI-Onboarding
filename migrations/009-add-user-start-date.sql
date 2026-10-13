-- Migration 009: add User.startDate (official start date)
-- Date: 2026-10-13
-- Why: the "Official Start Date" shown to employees was being read from
--   OnboardingRecord.startDate, which is stamped NOW() whenever the account is
--   provisioned -- not when the person actually started. Accounts with no
--   OnboardingRecord (admins, supervisors, some developers) rendered a blank
--   line because the whole sentence was hidden behind a null check.
--
--   The official start date is an HR fact about the person, not a property of
--   the onboarding journey, so it belongs on User. Keeping it there means it
--   survives qaReset (which wipes and recreates OnboardingRecord) and is
--   visible regardless of onboarding state. Admins set it via
--   Users & Assignments.
--
-- Run on EVERY database (dev + NAS). No migration runner - apply manually:
--   mysql -h <host> -u <user> -p <database> < 009-add-user-start-date.sql
--
-- Verify:
--   SHOW COLUMNS FROM `User` LIKE 'startDate';
--   SELECT id, email, startDate FROM `User`;
--
-- Roll back:
--   ALTER TABLE `User` DROP COLUMN `startDate`;

-- 1. Add the column (MySQL has no ADD COLUMN IF NOT EXISTS; use information_schema + PREPARE)
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'User'
     AND COLUMN_NAME = 'startDate'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `User` ADD COLUMN `startDate` DATETIME(3) NULL',
  'DO 0');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Backfill from whatever onboarding start date we already have, so existing
--    employees keep showing the date they see today instead of going blank.
--    Only fills NULLs -- never overwrites an admin-entered value.
UPDATE `User` u
  JOIN `OnboardingRecord` r ON r.`userId` = u.`id`
   SET u.`startDate` = r.`startDate`
 WHERE u.`startDate` IS NULL
   AND r.`startDate` IS NOT NULL;