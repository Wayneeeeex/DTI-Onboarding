-- Migration: add MODULE_COMPLETED criterion type
-- Date: 2026-09-15
-- Why: lets a phase completion criterion point directly at an onboarding
-- module (e.g. "watch the Introduction video") instead of going through
-- the Requirement bridge. Evaluated against UserModuleProgress (COMPLETED).
--
-- Run on EVERY database (dev + NAS). This repo has no migration runner,
-- so apply manually, e.g.:
--   mysql -h <host> -u <user> -p <database> < 001-add-module-completed-criterion.sql
-- Verify with:
--   SHOW COLUMNS FROM `PhaseCriterion` LIKE 'type';
-- Roll back with:
--   ALTER TABLE `PhaseCriterion` MODIFY `type`
--     ENUM('REQUIREMENT_APPROVED', 'MILESTONE_COMPLETED', 'MEETING_COMPLETED', 'JOURNAL_MIN_COUNT') NOT NULL;
--   (only if no MODULE_COMPLETED rows exist)

ALTER TABLE `PhaseCriterion` MODIFY `type`
  ENUM('REQUIREMENT_APPROVED', 'MILESTONE_COMPLETED', 'MEETING_COMPLETED', 'JOURNAL_MIN_COUNT', 'MODULE_COMPLETED') NOT NULL;
