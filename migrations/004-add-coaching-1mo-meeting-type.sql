-- Migration 004: Add COACHING_1MO to Meeting.meetingType ENUM
-- Run this on MySQL (e.g. NAS) before or after pulling code:
--
-- mysql -u <user> -p <dbname> < migrations/004-add-coaching-1mo-meeting-type.sql

ALTER TABLE `Meeting` 
  MODIFY COLUMN `meetingType` ENUM(
    'ORIENTATION', 
    'TARGET_SETTING', 
    'COACHING_3MO', 
    'COACHING_6MO', 
    'COACHING_1YR', 
    'OATH_TAKING', 
    'COACHING_1MO'
  ) NOT NULL;
