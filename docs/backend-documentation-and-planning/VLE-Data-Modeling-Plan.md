# 🎓 Virtual Learning Environment (VLE) Data Modeling

If the DTI Onboarding system is evolving into a true **Virtual Learning Environment (VLE)** — where onboarding consists of structured courses, video lessons, quizzes, and file submissions — we should move away from a single `content Json` field and adopt a structured, hierarchical database schema.

This document outlines how to adapt our existing Prisma schema to support a robust VLE architecture.

---

## The Core Concept: Hierarchy
In a VLE, content is structured hierarchically. We need to break down our current `OnboardingModule` into two distinct concepts:

1. **Course (The Container):** E.g., "Company Orientation"
2. **Lesson (The Content):** E.g., "Welcome Video" (Video), "DTI Handbook" (Document), "Orientation Quiz" (Quiz).

By separating these, we can track exactly how far a user has progressed within a specific course (e.g., "Watched 2 out of 5 videos").

---

## Proposed Prisma Schema Updates

Here is how we would restructure the database to support this:

### 1. The Content Models (Course & Lesson)

```prisma
// Replaces the old OnboardingModule
model Course {
  id          String    @id @default(uuid())
  title       String
  description String?
  order       Int       // Defines the sequence of courses
  isArchived  Boolean   @default(false)

  lessons     Lesson[]  // A Course contains many Lessons
  progress    CourseProgress[] 
}

enum LessonType {
  VIDEO
  DOCUMENT
  QUIZ
  FILE_UPLOAD
}

model Lesson {
  id          String     @id @default(uuid())
  courseId    String
  title       String
  description String?
  type        LessonType // Dictates how the frontend renders this lesson
  contentUrl  String?    // URL to the video, PDF, or external form
  order       Int        // Defines the sequence of lessons within the course
  
  course      Course     @relation(fields: [courseId], references: [id], onDelete: Cascade)
  progress    LessonProgress[]
}
```

### 2. The Tracking Models (CourseProgress & LessonProgress)

We need to track progress at two levels: the macro level (is the Course done?) and the micro level (did they finish watching this specific video?).

```prisma
// Tracks overall course completion (Replaces UserModuleProgress)
model CourseProgress {
  id          String       @id @default(uuid())
  userId      String
  courseId    String
  status      ModuleStatus // NOT_STARTED, IN_PROGRESS, COMPLETED
  startedAt   DateTime?
  completedAt DateTime?
  
  user        User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  course      Course       @relation(fields: [courseId], references: [id], onDelete: Cascade)

  @@unique([userId, courseId])
}

// Tracks granular, lesson-by-lesson completion
model LessonProgress {
  id             String       @id @default(uuid())
  userId         String
  lessonId       String
  status         ModuleStatus // NOT_STARTED, IN_PROGRESS, COMPLETED
  
  // --- VLE Specific Tracking Fields ---
  watchTimeSecs  Int?         // For VIDEO: Let users resume exactly where they paused
  score          Float?       // For QUIZ: Store their quiz grade
  submissionData Json?        // For FILE_UPLOAD / FORMS: {"fileUrl": "..."}
  
  completedAt    DateTime?

  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  lesson         Lesson       @relation(fields: [lessonId], references: [id], onDelete: Cascade)

  @@unique([userId, lessonId])
}
```

---

## How This Works in Practice

Let's walk through how this schema handles your specific requirements:

### Scenario 1: Watching an Orientation Video
1. The Admin creates a `Course` called "Company Orientation".
2. The Admin adds a `Lesson` to that course with `type = VIDEO` and `contentUrl = "https://youtube.com/..."`.
3. When the Trainee opens the video, the frontend creates a `LessonProgress` record with `status = IN_PROGRESS`.
4. Every 10 seconds, the frontend pings the backend to update `watchTimeSecs`. If the user closes their browser, they can resume exactly where they left off!
5. When the video reaches 95% completion, the frontend marks `status = COMPLETED`.

### Scenario 2: Employee ID Submission
1. The Admin creates a `Course` called "Onboarding Paperwork".
2. The Admin adds a `Lesson` with `type = FILE_UPLOAD` called "Submit ID".
3. The Trainee uploads their ID to Supabase Storage.
4. The frontend updates the `LessonProgress` record, setting `status = COMPLETED` and saving `submissionData = { "idType": "Passport", "fileUrl": "https://..." }`.

### Scenario 3: Checking Overall Progress
Because we have the `CourseProgress` table, the frontend doesn't need to calculate progress by looking at every single lesson. 
- A simple query to `CourseProgress` powers the Dashboard UI (e.g., showing the "Company Orientation" card at 60% completion).
- The backend can use a background job or a Prisma middleware to automatically update `CourseProgress` to `COMPLETED` once all child `LessonProgress` records for that user are marked as `COMPLETED`.

---

## Why This is Better for a VLE
* **Granular Analytics:** You can see exactly which videos users are getting stuck on, or what quiz questions they are failing.
* **Resume Capability:** Storing `watchTimeSecs` provides a premium Netflix-like learning experience.
* **Scalable Content:** You can add 50 lessons to a course without changing the database schema. The frontend just dynamically renders a Video Player, a PDF Viewer, or an Upload Dropzone based on the `Lesson.type`.
