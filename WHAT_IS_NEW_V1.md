# What's New in DTI 11 Onboarding System — v1.1 Upgrade & Patch Notes

**Release:** v1.1 Production Upgrade & Glitch Resolution  
**Agency:** Department of Trade and Industry Region 11 (DTI Region XI)  
**System:** DTI 11 Employee Onboarding & Authentication System  
**Date:** October 2026  

---

## 📋 Table of Contents
1. [Landing Page, Branding & Authentication](#1-landing-page-branding--authentication)
2. [Transactional Email Engine & Automation](#2-transactional-email-engine--automation)
3. [Admin Management Module](#3-admin-management-module)
4. [Supervisor Experience & Coaching Hub](#4-supervisor-experience--coaching-hub)
5. [Employee Experience & Critical Glitch Fixes](#5-employee-experience--critical-glitch-fixes)
6. [Database Schema & Migrations](#6-database-schema--migrations)
7. [NAS Deployment & Runbook](#7-nas-deployment--runbook)

---

## 1. Landing Page, Branding & Authentication

### 1.1 Official Branding & Text Overhaul
- **Agency Header:** Updated across the public landing page, TopNav, and Sidebar to `Department of Trade and Industry Region 11` (all placeholder text removed).
- **Welcome Headline:** Replaced with `Welcome to DTI Region 11 — Your Journey Starts Here`.
- **Portal Sub-headline:** Replaced with:  
  > *"This is your official gateway to a smooth, secure, and guided onboarding experience, designed to help every new employee become DTI 11-ready from Day One."*
- **Employee Induction Card:** Renamed card title to `Employee Induction & Requirements` and updated body text to:  
  > *"Complete your onboarding checklist, access essential information, and submit your required documents electronically."*
- **Office Location:** Updated to `DTI Region 11` | Sub-line: `Mintrade Bldg., Monteverde-Sales Sts., Davao City`.
- **Footer Copyright:** Standardized to:  
  `© 2026 Department of Trade and Industry - Region XI. All rights reserved. | DTI 11 Employee Onboarding & Authentication System.`

### 1.2 Forgot Password Module
- **Updated Recovery Instructions:**  
  `"If you have lost access to your DTI 11 onboarding account, please follow the instructions below:"`
- **Admin Request Section:** Renamed from `IT/Supervisor Request` to `Admin Request` with official HR instructions:  
  `"Please log in to your HRIS account and proceed to the 'Request Form' to submit a reset request. If you are unable to access your HRIS account, you may contact the HR Team through email, Viber, or Messenger for assistance."`
- **Cleanup:** Completely removed the obsolete external `Help Desk` link and section.

---

## 2. Transactional Email Engine & Automation

All transactional emails use the official sender address: `dti11.hrunit@gmail.com` with responsive HTML card layouts.

### 2.1 Account Creation Welcome Email
- **Trigger:** Immediate dispatch when an administrator creates a new account.
- **Subject:** `Onboarding Account Details`
- **Content:**
  - Salutation: `Dear [Employee Name],`
  - Welcome Message: `Welcome to DTI 11! Your onboarding account has been created. Please see your account details below:`
  - Highlighted Credentials Card: Username, Temporary Password, and Direct System Access Link.
  - Security Advisory: `Please log in and change your temporary password upon your first access.`
  - Sign-off: Commendation from RO FAD-HR Team.
  - Footer: System-generated notice (do not reply).

### 2.2 Document Verification Decision Email
- **Trigger:** Dispatched whenever an Administrator reviews (Approves or Disapproves) a submitted requirement document.
- **Subject:** `Status of Submission of [Document Name]`
- **Content:** Notifies the employee with clear status badges. If disapproved, dynamically displays the Admin's feedback comments/remarks so the employee can re-upload corrections.

### 2.3 Certificate of Completion Email Card
- **Trigger:** Dispatched automatically upon reaching 100% onboarding milestone completion.
- **Subject:** `Certification of Completion - DTI 11 Onboarding Program`
- **Content:** Formal commendation citing DTI Core Values, `"Serbisyong Higit pa sa Inaasahan"`, and includes a direct link to the Employee Feedback Survey.

### 2.4 Idle Account Milestone Automated Reminders
- **Engine:** Automated cron scheduler runs hourly and checks active employee onboarding progress against their `Orientation Date` / `Start Date`.
- **Milestone Triggers:** Automatically alerts employees idle or incomplete at:
  - **1 Month** post-orientation
  - **3 Months** post-orientation
  - **6 Months** post-orientation
  - **1 Year** post-orientation
- **Subject:** `Reminder: Your DTI 11 Onboarding Journey Awaits`
- **Deduplication:** State tracked in the database `Milestone` table to prevent repeated notifications.

---

## 3. Admin Management Module

### 3.1 Navigation & Dashboard Usability
- **Clickable KPI Stat Cards:** Total count metrics on the Admin Dashboard (`Total Employees`, `Supervisors`, `Pending Document Approvals`, `Pending Trainings`) now act as clickable shortcuts directly routing to their corresponding filtered management views.
- **Module Renaming:**
  - Admin sidebar label renamed from `Staff Supervision` to `Employee Tracking`.
  - Supervisee tracker page header renamed to `Employee Progress Tracker`.
- **Notification Settings Cleanup:** Removed unused `SMS Alerts` and `Weekly Progress Digest` switches in User Settings while keeping `Email Notifications` and `Two-Factor Authentication (2FA)` fully functional.

### 3.2 Supervision Terminology & Accomplished Dates
- Changed label `Supervisor Feedback/Notes` to `Comment`.
- Changed modal action button from `Save Decision` to `Save`.
- Changed section title `Quiz Submissions and Grades` to `Modules`.
- **Exact Date Reflection:** On "Met" status indicators, the system now displays the exact historical timestamp accomplished (e.g. date submitted/approved).

### 3.3 Dynamic Meeting & Coaching Types
- **Standardized Dropdown:** Renamed `Select Supervisee` to `Select Employee`, formatted as `[Employee Name] - [Position]` (clean format without division clutter).
- **Static Types Updated:**
  - Renamed `General Orientation` to `Orientation for New Employees`.
  - Added `1 on 1 Orientation with Onboarding Partner`.
- **Dynamic Types Manager:** Built an Admin Settings CRUD interface in `HomepageConfigPage.jsx` allowing administrators to create and manage custom meeting types stored in the database (`CustomMeetingType` table). Custom meeting types automatically appear in supervisor scheduling dropdowns.

### 3.4 Training Request Approvals
- **Glitch Fix:** Employees submitting external/internal training requests via their checklist are now fully reviewable.
- **Admin Review Modal:** Clickable trigger on Admin Dashboard opens a review modal displaying employee training submissions, hours, provider, and proof attachments with options to **Approve**, **Reject**, or **Mark Attended**.

### 3.5 Feedback Form Engine & Analytics Export
- **Survey Link Config:** Administrators can embed an external Microsoft Forms or survey link via `HomepageConfigPage.jsx`.
- **Export to Excel / CSV:** Added an instant **Export to Excel / CSV** button to download all collected employee feedback responses for HR reporting and analytics.

---

## 4. Supervisor Experience & Coaching Hub

### 4.1 Dashboard Improvements & Metric Sync
- **Clickable KPI Cards:** Supervisor KPI cards now route directly to `Employee Progress Tracker` and `Coaching & Meetings`.
- **Scheduled Meetings Count Glitch Resolved:** Fixed the calculation flaw where the summary KPI badge showed "1" even when multiple upcoming meetings were scheduled.

### 4.2 Supervisor Learning Video Carousel (New Feature)
- Added an interactive coaching, leadership, and mentoring video carousel in the supervisor dashboard.
- Clicking any video card opens a full modal player.
- Administrators can add, edit, or remove supervisor video guides via the Admin Homepage Settings panel.

---

## 5. Employee Experience & Critical Glitch Fixes

### 5.1 Progress Calculation Bug (94% / 16 of 17 tasks) Resolved
- **Problem:** When an upcoming coaching meeting was scheduled, the denominator increased by 1 (from 16 to 17), causing employees who completed all modules and requirements to remain stuck at `94% (16/17 tasks)`.
- **Fix:** Progress logic now guarantees 100% completion when all checklist requirements are met or when the onboarding phase record is marked complete.

### 5.2 Video Setup Error 153 Resolved
- **Problem:** Video players embedded on the employee dashboard threw Player Error 153 when loading direct video files or Google Drive links due to iframe sandbox restrictions.
- **Fix:** Engineered intelligent `getEmbedInfo(url)` helper:
  - Detects YouTube and Vimeo embed URLs.
  - Normalizes Google Drive `/view` URLs to embeddable `/preview`.
  - Renders direct `.mp4` and storage files in a responsive HTML5 `<video controls playsInline>` player instead of an iframe.

### 5.3 Urgent Actions Start Date Display
- Cleaned up the lower section of the Urgent Actions widget with a high-contrast pill badge displaying the employee's start date and days elapsed.

### 5.4 Modules Page UI Cleanup
- Removed the instructional text box `"💡 How this module works: Read the content..."`.
- Redesigned and enlarged the quiz call-to-action prompt card for prominent visual hierarchy.

### 5.5 Checklist Pagination & Calendar Sync
- **Pagination & Minification:** Added 5-item pagination with collapsible/minimize toggles to the Reflective Journal, Training Requests, and Coaching Meeting lists to eliminate long page scrolling.
- **Calendar Synchronization:** Encoded Reflective Journal entries now automatically sync to the employee calendar view.
- **Clickable Calendar Items:** Clicking any milestone, module deadline, meeting, or journal entry opens a detailed view modal with full event metadata.

---

## 6. Database Schema & Migrations

Database migration file created at [migrations/005-v1-upgrades-and-features.sql](file:///Users/wayne/onboard/DTI11OnboardingProject/migrations/005-v1-upgrades-and-features.sql) and merged into [schema.sql](file:///Users/wayne/onboard/DTI11OnboardingProject/schema.sql):

```sql
-- 1. Expand Meeting.meetingType column
ALTER TABLE `Meeting` MODIFY `meetingType` VARCHAR(191) NOT NULL;

-- 2. Custom meeting types created by Admins
CREATE TABLE IF NOT EXISTS `CustomMeetingType` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `name` VARCHAR(191) NOT NULL UNIQUE,
  `description` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 3. Supervisor Coaching & Mentoring Videos
CREATE TABLE IF NOT EXISTS `SupervisorLearningVideo` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `title` VARCHAR(191) NOT NULL,
  `category` VARCHAR(191) NOT NULL DEFAULT 'COACHING',
  `videoUrl` TEXT NOT NULL,
  `thumbnailUrl` TEXT NULL,
  `durationMinutes` INT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 4. Employee Feedback Survey Responses
CREATE TABLE IF NOT EXISTS `FeedbackResponse` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `userId` VARCHAR(191) NOT NULL,
  `rating` INT NOT NULL DEFAULT 5,
  `feedback` TEXT NULL,
  `submittedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 5. MS Forms survey link configuration
ALTER TABLE `HomepageConfig` ADD COLUMN IF NOT EXISTS `feedbackFormUrl` TEXT NULL;
```

---

## 7. NAS Deployment & Runbook

Follow these steps to deploy this update to your Synology NAS:

### Step 1: Run Database Migration
Execute the migration script against your NAS MySQL database:
```bash
mysql -h $DB_HOST -u $DB_USER -p $DB_NAME < migrations/005-v1-upgrades-and-features.sql
```

### Step 2: Pull Latest Code & Rebuild
```bash
cd /volume1/web/dti11-onboarding   # (or your repo deployment directory)
git pull origin main
npm install --production=false
npm run build
```

### Step 3: Restart Application Server
```bash
pkill -f "node server/server.js"
nohup node server/server.js > server.log 2>&1 &
```

### Step 4: Verify Deployment
```bash
curl http://localhost:3000/api/health
```
*(Perform a browser hard-refresh with `Ctrl + F5` or `Cmd + Shift + R` to clear cached frontend scripts).*
