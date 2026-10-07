-- Migration 006: remove the duplicate 1-on-1 orientation meeting type
-- Date: 2026-10-07
-- Why: migrations/005 seeded CustomMeetingType.PARTNER_ORIENTATION for the
--   "1 on 1 Orientation with Onboarding Partner" concept, but the UI shipped
--   the code ORIENTATION_1ON1 for the same thing. Both ended up in the table,
--   so admins saw two near-identical options and any Meeting rows created
--   before this cleanup point at a code no seeded row describes.
--
-- ORIENTATION_1ON1 is kept as the canonical code (it is what MeetingsPage and
-- PhasesPage referenced); PARTNER_ORIENTATION is removed. Any existing
-- Meeting rows using PARTNER_ORIENTATION are repointed first.
--
-- Run on EVERY database (dev + NAS). No migration runner — apply manually:
--   mysql -h <host> -u <user> -p <database> < 006-dedupe-partner-orientation.sql
--
-- Verify:
--   SELECT id, code, label FROM CustomMeetingType ORDER BY code;
--   SELECT DISTINCT meetingType FROM Meeting;

-- 1. Repoint any meetings created under the seeded-but-unused code.
UPDATE `Meeting`
   SET `meetingType` = 'ORIENTATION_1ON1'
 WHERE `meetingType` = 'PARTNER_ORIENTATION';

-- 2. Repoint any MEETING_COMPLETED criteria that referenced the old code.
UPDATE `PhaseCriterion`
   SET `targetRef` = 'ORIENTATION_1ON1'
 WHERE `type` = 'MEETING_COMPLETED'
   AND `targetRef` = 'PARTNER_ORIENTATION';

-- 3. Drop the duplicate seed row.
DELETE FROM `CustomMeetingType` WHERE `code` = 'PARTNER_ORIENTATION';

-- 4. Make sure the canonical code exists even on databases seeded differently.
INSERT IGNORE INTO `CustomMeetingType` (`id`, `code`, `label`, `isSystem`)
VALUES ('cmt-02', 'ORIENTATION_1ON1', '1 on 1 Orientation with Onboarding Partner', true);