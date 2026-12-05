-- One explicit user-triggered session extension (3 hours, 8-hour total cap).
-- Apply before restarting the backend, on the NAS and on existing local databases:
--   mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < migrations/014-add-session-extension.sql
-- Verify: SHOW COLUMNS FROM `AuthSession` LIKE 'extensionCount';
ALTER TABLE `AuthSession`
    ADD COLUMN `extensionCount` INT NOT NULL DEFAULT 0,
    ADD COLUMN `extendedAtMs` BIGINT NULL;
