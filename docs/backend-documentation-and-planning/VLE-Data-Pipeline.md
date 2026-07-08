# 🚰 VLE Data Pipeline & Architecture Flow

When operating as a Virtual Learning Environment (VLE), data needs to flow seamlessly between the user's browser, our backend, and our database. Because a VLE tracks highly granular data (like the exact second a user paused a video), the pipeline must be fast, secure, and reliable.

This document illustrates how data is passed across the stack during key VLE operations.

---

## 1. The Video Tracking Pipeline (Heartbeat)

One of the most complex operations in a VLE is tracking video watch time. We don't want to wait until the video ends to save progress—if the user's computer crashes, they would lose their spot! Instead, we use a "heartbeat" pipeline.

### How Data is Passed:
1. The **React Frontend** tracks the video player's current timestamp.
2. Every 10 seconds, React fires a silent `POST` request (the "heartbeat") to the **Express Backend**.
3. **Express** verifies the user's JWT and updates their `LessonProgress` in the **PostgreSQL Database** via Prisma.

```mermaid
sequenceDiagram
    autonumber
    participant User as 👤 Trainee
    participant React as ⚛️ React (Vite)
    participant Express as 🚀 Express (Node)
    participant DB as 🐘 PostgreSQL (Prisma)

    User->>React: Clicks "Play" on Orientation Video
    
    loop Every 10 seconds (Heartbeat)
        React->>Express: POST /api/lessons/123/progress<br/>{ "watchTimeSecs": 45 }
        
        Note over Express: 1. Rate Limiter checks Redis<br/>2. authMiddleware verifies JWT
        
        Express->>DB: prisma.lessonProgress.update({<br/> data: { watchTimeSecs: 45 }<br/>})
        DB-->>Express: Success
        Express-->>React: 200 OK
    end
    
    User->>React: Reaches end of video
    React->>Express: POST /api/lessons/123/progress<br/>{ "status": "COMPLETED" }
    
    Express->>DB: Update LessonProgress to COMPLETED
    
    Note over Express, DB: Backend checks if this was the<br/>LAST lesson in the Course.
    
    alt All Lessons in Course Completed
        Express->>DB: Update CourseProgress to COMPLETED
    end
    
    Express-->>React: 200 OK (courseComplete: true)
    React-->>User: 🎉 Show Confetti & "Course Done!" UI
```

---

## 2. The File Submission Pipeline (Action Modules)

When an employee needs to upload a file (e.g., submitting their Government ID or a signed NDA), the data pipeline involves **Supabase Storage** to handle the heavy file, while our database only stores the lightweight URL.

### How Data is Passed:
1. The file itself **does not** go through our Express server (which would slow down the API). Instead, **React** uploads it directly to **Supabase Storage**.
2. Supabase returns a public/signed URL for the file.
3. React sends that URL (along with any form data) to **Express**.
4. Express saves the URL inside the `submissionData` JSON column in the database.

```mermaid
sequenceDiagram
    autonumber
    participant User as 👤 Trainee
    participant React as ⚛️ React
    participant Storage as ☁️ Supabase Storage
    participant Express as 🚀 Express API
    participant DB as 🐘 PostgreSQL

    User->>React: Selects "GovID.jpg" and clicks Submit
    
    Note over React, Storage: Direct Upload to Edge Network
    React->>Storage: PUT /storage/v1/object/onboarding/GovID.jpg
    Storage-->>React: Returns File URL (https://...)
    
    React->>Express: POST /api/lessons/456/submit<br/>{ "fileUrl": "https://..." }
    
    Note over Express: Zod validates the payload<br/>(ensures URL is valid)
    
    Express->>DB: prisma.lessonProgress.update({<br/> data: { <br/>  status: 'COMPLETED',<br/>  submissionData: { fileUrl: 'https://...' }<br/> }<br/>})
    DB-->>Express: Success
    Express-->>React: 200 OK
    React-->>User: ✅ "Submission Successful" Alert
```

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
```

## Summary of Data Responsibilities

| Layer | Responsibility in the VLE |
| :--- | :--- |
| **React (Zustand/Context)** | Caches course progress locally so the UI feels instantaneous. Calculates when to send a "heartbeat" ping during videos. |
| **Vite Dev Server** | Proxies `/api` requests to Express during local development to avoid CORS issues. |
| **Express Router** | Validates incoming payloads using `Zod` (e.g., ensuring quiz answers are submitted as an array). |
| **Express Middleware** | `rateLimiter` (Redis) prevents spamming the progress endpoint. `authMiddleware` ensures the user is logged in. |
| **Prisma (PostgreSQL)** | Safely updates relational tracking data (`CourseProgress`, `LessonProgress`) and enforces unique constraints (one progress record per user per lesson). |
| **Supabase Storage** | Handles all heavy lifting for file uploads (PDFs, Images) so the Node.js server doesn't crash from memory overload. |
