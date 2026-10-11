-- Migration 007: Add Email Two-Factor Authentication (2FA)
-- Why: Supports 2FA via 6-digit email OTP security code.

-- 1. Add twoFactorEnabled to UserSettings table
ALTER TABLE `UserSettings` ADD COLUMN IF NOT EXISTS `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT true;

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
