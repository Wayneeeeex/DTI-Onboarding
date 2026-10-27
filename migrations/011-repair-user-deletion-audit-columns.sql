-- Repair databases initialized from the schema with truncated audit column names.
-- Back up the database, then apply manually on MySQL 8:
-- mysql -h <host> -u <user> -p <database> < migrations/011-repair-user-deletion-audit-columns.sql
-- If the audit table is missing entirely, apply migration 010 first.
-- Each rename preserves data and is skipped if the old column is absent or the
-- correct column already exists. Re-running this file is safe.

SET @audit_repair_sql = (
  SELECT IF(SUM(COLUMN_NAME = 'elatedRows') = 1 AND SUM(COLUMN_NAME = 'relatedRows') = 0,
    'ALTER TABLE `UserDeletionAudit` RENAME COLUMN `elatedRows` TO `relatedRows`', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserDeletionAudit'
);
PREPARE audit_repair FROM @audit_repair_sql;
EXECUTE audit_repair;
DEALLOCATE PREPARE audit_repair;

SET @audit_repair_sql = (
  SELECT IF(SUM(COLUMN_NAME = 'elatedCounts') = 1 AND SUM(COLUMN_NAME = 'relatedCounts') = 0,
    'ALTER TABLE `UserDeletionAudit` RENAME COLUMN `elatedCounts` TO `relatedCounts`', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserDeletionAudit'
);
PREPARE audit_repair FROM @audit_repair_sql;
EXECUTE audit_repair;
DEALLOCATE PREPARE audit_repair;

SET @audit_repair_sql = (
  SELECT IF(SUM(COLUMN_NAME = 'estoredAt') = 1 AND SUM(COLUMN_NAME = 'restoredAt') = 0,
    'ALTER TABLE `UserDeletionAudit` RENAME COLUMN `estoredAt` TO `restoredAt`', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserDeletionAudit'
);
PREPARE audit_repair FROM @audit_repair_sql;
EXECUTE audit_repair;
DEALLOCATE PREPARE audit_repair;

SET @audit_repair_sql = (
  SELECT IF(SUM(COLUMN_NAME = 'estoredByName') = 1 AND SUM(COLUMN_NAME = 'restoredByName') = 0,
    'ALTER TABLE `UserDeletionAudit` RENAME COLUMN `estoredByName` TO `restoredByName`', 'SELECT 1')
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserDeletionAudit'
);
PREPARE audit_repair FROM @audit_repair_sql;
EXECUTE audit_repair;
DEALLOCATE PREPARE audit_repair;

SHOW COLUMNS FROM `UserDeletionAudit`;
