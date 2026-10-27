-- Apply before restarting the backend. Existing tokens without a session ID
-- will require a fresh login. Times are server epoch milliseconds, not DATETIME.
CREATE TABLE IF NOT EXISTS `AuthSession` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAtMs` BIGINT NOT NULL,
    `lastActivityAtMs` BIGINT NOT NULL,
    `expiresAtMs` BIGINT NOT NULL,
    PRIMARY KEY (`id`),
    INDEX `AuthSession_userId_idx` (`userId`),
    INDEX `AuthSession_expiresAtMs_idx` (`expiresAtMs`),
    CONSTRAINT `AuthSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
