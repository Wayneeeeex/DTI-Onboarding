# 🚰 VLE Data Pipeline & Architecture Flow (Revised)

> **Terminology note:** This revision uses `OnboardingModule` / `UserModuleProgress` to match the naming already established in the DTI Onboarding RBAC Planning doc (previously this document used `Lesson`/`Course`). Keep one canonical term across all docs going forward.

When operating as a Virtual Learning Environment (VLE), data needs to flow seamlessly between the user's browser, our backend, and our database. Because a VLE tracks highly granular data (like the exact second a user paused a video), the pipeline must be fast, secure, and reliable.

This document illustrates how data is passed across the stack during key VLE operations.

---

## 1. The Video Tracking Pipeline (Heartbeat)

One of the most complex operations in a VLE is tracking video watch time. We don't want to wait until the video ends to save progress — if the user's computer crashes, they would lose their spot! Instead, we use a "heartbeat" pipeline.

### How Data is Passed:
1. The **React Frontend** tracks the video player's current timestamp.
2. Every 10 seconds, React fires a silent `POST` request (the "heartbeat") to the **Express Backend**.
3. **Express** validates the payload with `Zod`, verifies the user's JWT, and updates their `UserModuleProgress` in the **PostgreSQL Database** via Prisma.
4. On the `COMPLETED` event only (not every heartbeat), Express checks whether this was the last module in the sequence and updates overall course completion accordingly.

```mermaid
sequenceDiagram
    autonumber
    participant User as 👤 Trainee
    participant React as ⚛️ React (Vite)
    participant Express as 🚀 Express (Node)
    participant DB as 🐘 PostgreSQL (Prisma)

    User->>React: Clicks "Play" on Orientation Video

    loop Every 10 seconds (Heartbeat)
        React->>Express: POST /api/modules/123/progress<br/>{ "watchTimeSecs": 45 }

        Note over Express: 1. Rate Limiter checks Redis<br/>2. authMiddleware verifies JWT<br/>3. Zod validates payload shape

        Express->>DB: prisma.userModuleProgress.update({<br/> data: { watchTimeSecs: 45 }<br/>})
        DB-->>Express: Success
        Express-->>React: 200 OK
    end

    User->>React: Reaches end of video
    React->>Express: POST /api/modules/123/progress<br/>{ "status": "COMPLETED" }

    Express->>DB: Update UserModuleProgress to COMPLETED

    Note over Express, DB: This check runs ONLY on the<br/>COMPLETED event, not on every<br/>heartbeat, to avoid redundant queries.

    alt All Modules in Sequence Completed
        Express->>DB: Update overall onboarding progress to COMPLETED
    end

    Express-->>React: 200 OK (onboardingComplete: true)
    React-->>User: 🎉 Show Confetti & "Onboarding Done!" UI
```

**Future optimization (not required now):** at higher concurrent-user volumes, writing every 10s heartbeat directly to Postgres could become wasteful. A later revision could have heartbeats write to **Redis** (already in the stack) as a fast buffer, with a periodic job flushing the latest watch-time to Postgres every 30–60s instead of on every request. Flagging this now so it isn't forgotten if load ever becomes a concern — not needed for the current scale.

---

## 2. The File Submission Pipeline (Action Modules)

When an employee needs to upload a file (e.g., submitting their Government ID or a signed NDA), the data pipeline involves **Supabase Storage** to handle the heavy file, while our database only stores the lightweight URL.

Because these files can include sensitive PII (Gov IDs, signed legal documents), **React does not have standing write access to the bucket.** Instead, Express issues a short-lived, path-scoped **signed upload URL** first, and React uses that single-use URL to upload directly to Supabase — this keeps the performance benefit (heavy files never pass through the Node server) while closing off the risk of a client being able to write arbitrary files to arbitrary paths.

### How Data is Passed:
1. React tells Express it wants to upload a file for a specific module submission.
2. Express validates the request (auth, file type/size intent) and asks Supabase to generate a **signed upload URL** scoped to that user's own path (e.g. `onboarding/{userId}/{moduleId}/...`).
3. React uses that signed URL to `PUT` the file directly to Supabase Storage.
4. Supabase returns the final file URL.
5. React sends that URL to Express, which re-validates the payload with `Zod` and saves it inside the `submissionData` JSON column.

```mermaid
sequenceDiagram
    autonumber
    participant User as 👤 Trainee
    participant React as ⚛️ React
    participant Express as 🚀 Express API
    participant Storage as ☁️ Supabase Storage
    participant DB as 🐘 PostgreSQL

    User->>React: Selects "GovID.jpg" and clicks Submit

    React->>Express: POST /api/modules/456/upload-url<br/>{ "fileName": "GovID.jpg", "fileType": "image/jpeg" }

    Note over Express: authMiddleware verifies JWT<br/>Validates file type/size limits<br/>Scopes path to onboarding/{userId}/456/...

    Express->>Storage: Generate signed upload URL<br/>(short-lived, single path only)
    Storage-->>Express: Signed URL
    Express-->>React: { "uploadUrl": "https://...", "path": "..." }

    Note over React, Storage: Direct Upload via Signed URL<br/>(bypasses Express for the heavy bytes)
    React->>Storage: PUT [signed URL] with file bytes
    Storage-->>React: Upload confirmed

    React->>Express: POST /api/modules/456/submit<br/>{ "filePath": "onboarding/{userId}/456/GovID.jpg" }

    Note over Express: Zod validates the payload<br/>(ensures path matches expected scope)

    Express->>DB: prisma.userModuleProgress.update({<br/> data: { <br/>  status: 'COMPLETED',<br/>  submissionData: { filePath: '...' }<br/> }<br/>})
    DB-->>Express: Success
    Express-->>React: 200 OK
    React-->>User: ✅ "Submission Successful" Alert
```

**Bucket security requirement:** the Supabase Storage bucket must have **Row Level Security (RLS) policies** enforcing that a user's signed URL can only ever target `onboarding/{their own userId}/...` — never another user's folder. This is what actually prevents privilege escalation, since the signed URL alone is only as safe as the policy scoping it.

**Validation requirements (both client and server side):**
- File type allowlist (e.g. `image/jpeg`, `image/png`, `application/pdf` only).
- Max file size cap enforced before the signed URL is even issued.
- Client-side checks are for fast user feedback only — the real enforcement must happen server-side (Express) and via the Storage policy, since client-side checks can always be bypassed.

---

## 3. High-Level Architecture Stack

To visualize how the pieces fit together globally for the VLE:

```mermaid
architecture-beta
    group frontend(cloud)[Frontend / Client]
    service browser(internet)[User Browser] in frontend
    service react(js)[React SPA (Vite)] in frontend

    browser:R --> L:react

    group backend(server)[Backend / Monolith]
    service express(server)[Express API] in backend
    service redis(database)[Redis Cache] in backend

    react:R --> L:express
    express:B --> T:redis

    group data(cloud)[Data Layer (Supabase)]
    service postgres(database)[PostgreSQL] in data
    service storage(disk)[Blob Storage] in data

    express:R --> L:postgres
    express:R --> L:storage
    react:B --> B:storage
```

> Note the added `react → storage` edge: direct file upload traffic goes straight from the browser to Storage using the signed URL Express issued — Express is only in the loop to *authorize* the upload, not to relay the file bytes.

## Summary of Data Responsibilities

| Layer | Responsibility in the VLE |
| :--- | :--- |
| **React (Zustand/Context)** | Caches onboarding progress locally so the UI feels instantaneous. Calculates when to send a "heartbeat" ping during videos. Requests signed upload URLs before file submissions. |
| **Vite Dev Server** | Proxies `/api` requests to Express during local development to avoid CORS issues. |
| **Express Router** | Validates incoming payloads using `Zod` (e.g., ensuring quiz answers are submitted as an array, file paths match expected scope). Issues signed Supabase upload URLs on request. |
| **Express Middleware** | `rateLimiter` (Redis) prevents spamming the progress endpoint. `authMiddleware` ensures the user is logged in and scopes signed URLs to their own userId. |
| **Prisma (PostgreSQL)** | Safely updates relational tracking data (`UserModuleProgress`) and enforces unique constraints (one progress record per user per module). |
| **Supabase Storage** | Handles all heavy lifting for file uploads (PDFs, Images) so the Node.js server doesn't crash from memory overload. RLS policies enforce per-user path scoping as the actual security boundary. |
