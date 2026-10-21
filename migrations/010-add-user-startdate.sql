-- Migration: Add missing startDate column to User table
-- This column is defined in schema.sql but was never applied to the live database.
-- The admin createUser and updateUser functions reference it, causing INSERT/UPDATE failures.

ALTER TABLE `User` ADD COLUMN `startDate` DATETIME(3) NULL AFTER `division`;
