-- Apply after 012, before enabling PDF imports. No PDF or extracted text is stored.
CREATE TABLE IF NOT EXISTS `UserImportDraft` (
    `id` VARCHAR(191) NOT NULL,
    `adminUserId` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `status` ENUM('READY', 'COMPLETED') NOT NULL DEFAULT 'READY',
    `createdAtMs` BIGINT NOT NULL,
    `expiresAtMs` BIGINT NOT NULL,
    `createdUserId` VARCHAR(191) NULL,
    `payloadHash` VARCHAR(64) NULL,
    PRIMARY KEY (`id`),
    INDEX `UserImportDraft_expiry_idx` (`expiresAtMs`),
    INDEX `UserImportDraft_created_idx` (`createdAtMs`),
    INDEX `UserImportDraft_admin_idx` (`adminUserId`),
    CONSTRAINT `UserImportDraft_admin_fkey` FOREIGN KEY (`adminUserId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `UserImportDraft_session_fkey` FOREIGN KEY (`sessionId`) REFERENCES `AuthSession` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `UserImportDraft_created_user_fkey` FOREIGN KEY (`createdUserId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
