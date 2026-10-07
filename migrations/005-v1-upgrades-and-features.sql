-- Migration 005: DTI Region 11 Upgrades & Feature Extensions
-- Run this on MySQL (e.g. NAS) before or after pulling code:
-- mysql -u <user> -p <dbname> < migrations/005-v1-upgrades-and-features.sql

-- 1. Modify Meeting.meetingType to VARCHAR(191) to support custom/dynamic meeting types
ALTER TABLE `Meeting` MODIFY COLUMN `meetingType` VARCHAR(191) NOT NULL;

-- 2. Create CustomMeetingType table for dynamic meeting and coaching configuration
CREATE TABLE IF NOT EXISTS `CustomMeetingType` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`),
    UNIQUE INDEX `CustomMeetingType_code_key`(`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 3. Create SupervisorLearningVideo table for supervisor coaching carousel
CREATE TABLE IF NOT EXISTS `SupervisorLearningVideo` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `videoUrl` VARCHAR(500) NOT NULL,
    `thumbnailUrl` VARCHAR(500) NULL,
    `category` VARCHAR(191) NOT NULL DEFAULT 'Coaching & Mentoring',
    `order` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 4. Create FeedbackResponse table & add feedbackFormUrl to HomepageConfig
ALTER TABLE `HomepageConfig` ADD COLUMN `feedbackFormUrl` VARCHAR(500) NULL;

CREATE TABLE IF NOT EXISTS `FeedbackResponse` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `batch` VARCHAR(191) NULL,
    `answers` JSON NOT NULL,
    `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 5. Seed default/static meeting types
INSERT IGNORE INTO `CustomMeetingType` (`id`, `code`, `label`, `isSystem`) VALUES
('cmt-01', 'ORIENTATION', 'Orientation for New Employees', true),
('cmt-02', 'PARTNER_ORIENTATION', '1 on 1 Orientation with Onboarding Partner', true),
('cmt-03', 'TARGET_SETTING', 'Target Setting Meeting', true),
('cmt-04', 'COACHING_1MO', '1st Month Coaching', true),
('cmt-05', 'COACHING_3MO', '3rd Month Coaching', true),
('cmt-06', 'COACHING_6MO', '6th Month Coaching', true),
('cmt-07', 'COACHING_1YR', '1st Year Coaching', true),
('cmt-08', 'OATH_TAKING', 'Oath Taking ceremony', true);
