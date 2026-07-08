# Backend Status Summary

This document serves as a high-level overview of the backend capabilities implemented so far, specifically highlighting the recent shift to a Virtual Learning Environment (VLE) architecture.

## 1. Core Architecture & Security
- **Express / Prisma / Supabase:** The backend is built on Express.js, using Prisma ORM connected to a Supabase PostgreSQL instance via connection pooling.
- **Hybrid Authentication:** Uses a dual-token system. Short-lived Access Tokens (JWT) are verified mathematically on every request, while long-lived Refresh Tokens are stored in HttpOnly cookies and tracked in Redis to allow for immediate revocation (e.g., on logout).
- **Rate Limiting:** A Redis-backed rate limiter protects endpoints against spam and brute-force attacks.

## 2. Role-Based Access Control (RBAC)
- **Roles:** The system enforces three distinct roles: `ADMIN`, `MENTOR`, and `EMPLOYEE`.
- **Provisioning:** Self-registration is disabled. Admins must explicitly create accounts via `POST /api/admin/users`.
- **Middleware:** `requireRole` middleware checks the user's role on protected routes to ensure they have permission to access specific features.

## 3. The Mentorship Engine
- **Assignment:** Admins can assign a specific Mentor to an Employee. 
- **Communication:** Employees can submit "Advice Requests" to their mentors. Mentors can view their assigned mentees' progress and resolve their advice requests.

## 4. The VLE Engine (Virtual Learning Environment)
Recently, the basic onboarding modules were upgraded to support full VLE capabilities:

### Data Modeling & Schema
- **Module Types:** Added a `ModuleType` enum (`VIDEO`, `DOCUMENT`, `QUIZ`, `FILE_UPLOAD`, `TEXT_CONTENT`, `EXTERNAL_LINK`) to `OnboardingModule` to tell the frontend exactly how to render the content.
- **Granular Progress:** Added `watchTimeSecs` to `UserModuleProgress` to support continuous video tracking, allowing users to pause and resume.
- **Dynamic Submissions:** Added `submissionData` (JSON) to track arbitrary inputs like quiz answers or file URLs without polluting the database with new tables.

### Endpoints
The `moduleRoutes.js` and `moduleController.js` were refactored to support the VLE:
- **`POST /api/modules/:id/progress`**: Accepts continuous heartbeat pings to save `watchTimeSecs`, and handles marking a module as `COMPLETED`.
- **`POST /api/modules/:id/upload-url`**: Generates a secure, path-scoped **signed upload URL** using the Supabase Service Role Key. This ensures heavy files go directly to Supabase Storage, keeping the Node server fast.
- **`POST /api/modules/:id/submit`**: The final step of the file upload pipeline. Validates the submitted file path using `zod` and saves it to the database.
