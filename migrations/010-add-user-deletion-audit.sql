-- Migration 010: user deletion audit trail (soft-recovery of deleted accounts)
-- Run on EVERY database (dev + NAS). No migration runner - apply manually:
--   mysql -h <host> -u <user> -p <database> < 010-add-user-deletion-audit.sql
--
-- Verify:
--   SHOW TABLES LIKE 'UserDeletionAudit';
--
-- Roll back:
--   DROP TABLE UserDeletionAudit;

CREATE TABLE IF NOT EXISTS `UserDeletionAudit` (
  `id`                    VARCHAR(191)  NOT NULL,
  `deletedUserId`         VARCHAR(191)  NOT NULL,
  `deletedUserName`       VARCHAR(191)  NULL,
  `deletedUserEmail`      VARCHAR(191)  NULL,
  `deletedUserEmployeeId` VARCHAR(64)   NULL,
  `deletedByUserId`       VARCHAR(191)  NULL,
  `deletedByName`         VARCHAR(191)  NULL,
  `userRow`               JSON          NOT NULL,
  `relatedRows`           JSON          NULL,
  `relatedCounts`         JSON          NULL,
  `deletedAt`             DATETIME(3)   NOT NULL,
  `restoredAt`            DATETIME(3)   NULL,
  `restoredByName`        VARCHAR(191)  NULL,
  PRIMARY KEY (`id`),
  KEY `idx_uda_deletedAt` (`deletedAt`),
  KEY `idx_uda_restored`  (`restoredAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

