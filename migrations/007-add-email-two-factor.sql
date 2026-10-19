-- Migration 007: Add Email Two-Factor Authentication (2FA)
-- Why: Supports 2FA via 6-digit email OTP security code.
--
-- Run on EVERY database (dev + NAS). No migration runner - apply manually:
--   mysql -h <host> -u <user> -p <database> < 007-add-email-two-factor.sql
--
-- NOTE: MySQL does NOT support "ADD COLUMN IF NOT EXISTS" (that is MariaDB
-- syntax and fails with ER_PARSE_ERROR 1064). The guard below uses
-- information_schema + PREPARE instead, so re-running is safe.
--
-- Verify:
--   SHOW COLUMNS FROM UserSettings LIKE 'twoFactorEnabled';
--   SHOW TABLES LIKE 'TwoFactorCode';
-- Roll back:
--   ALTER TABLE `UserSettings` DROP COLUMN `twoFactorEnabled`;
--   DROP TABLE IF EXISTS `TwoFactorCode`;

-- 1. Add twoFactorEnabled to UserSettings (idempotent)
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'UserSettings'
     AND COLUMN_NAME = 'twoFactorEnabled'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `UserSettings` ADD COLUMN `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT true',
  'DO 0');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Create TwoFactorCode table for 6-digit OTP codes with expiration
CREATE TABLE IF NOT EXISTS `TwoFactorCode` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `code` VARCHAR(10) NOT NULL,
    `expiresAt` DATETIME NOT NULL,
    `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    INDEX `TwoFactorCode_userId_idx`(`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;