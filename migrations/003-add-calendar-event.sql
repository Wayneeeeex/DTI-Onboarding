-- Migration: add CalendarEvent table (personal calendar entries)
-- Date: 2026-09-23
-- Why: server/controllers/employeeController.js (getCalendarEvents /
--   createCalendarEvent / deleteCalendarEvent) queries this table, but it was
--   never in schema.sql — only hand-created on dev. Fresh databases
--   (e.g. NAS re-init) 500 the whole Calendar tab without it.
-- IF NOT EXISTS makes this safe on databases where the table was created
-- by hand already (dev, NAS).
--
-- Run on EVERY database (dev + NAS). This repo has no migration runner,
-- so apply manually, e.g.:
--   mysql -h <host> -u <user> -p <database> < 003-add-calendar-event.sql
-- Verify with:
--   SHOW TABLES LIKE 'CalendarEvent';
-- Roll back with:
--   DROP TABLE IF EXISTS `CalendarEvent`;

CREATE TABLE IF NOT EXISTS `CalendarEvent` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `eventDate` VARCHAR(10) NOT NULL,
    `isImportant` BOOLEAN NOT NULL DEFAULT false,
    `reminderAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`),
    CONSTRAINT `CalendarEvent_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
