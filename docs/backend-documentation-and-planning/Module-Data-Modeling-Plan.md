# 🗄️ Module Data Modeling Strategy

## The Big Question: Do we need a new table for each module?

**The short answer is NO.** 

Creating a new database table for every single module (e.g., an `EmployeeIdSubmissionTable`, a `CompanyOrientationTable`, a `BenefitsEnrollmentTable`) is a database anti-pattern. It would mean that every time DTI HR wants to add a new step to the onboarding process, a developer has to write a database migration, change the backend, and deploy new code. 

Instead, our goal should be to make the system **dynamic and data-driven**.

## How the Current Schema Handles It

If you look at your current `prisma/schema.prisma` and `docs/Database-Schema.md`, you'll see we already have the perfect foundation:

```prisma
model OnboardingModule {
  id          String   @id @default(uuid())
  title       String
  description String?
  content     Json?      // <-- THIS IS THE SECRET WEAPON!
  order       Int
  // ...
}

model UserModuleProgress {
  id          String       @id @default(uuid())
  userId      String
  moduleId    String
  status      ModuleStatus // NOT_STARTED, IN_PROGRESS, COMPLETED
  // ...
}
```

The `content` field in `OnboardingModule` is of type `Json?`. This means instead of creating new tables for the *content* of a module, we can store a JSON object that tells the frontend how to render it.

For example, the **Company Orientation** module's JSON content might look like this:
```json
{
  "type": "video",
  "videoUrl": "https://youtube.com/.../orientation",
  "estimatedMinutes": 30
}
```

The **Employee ID Submission** module's JSON content might look like this:
```json
{
  "type": "file_upload",
  "allowedFormats": ["jpg", "png", "pdf"],
  "maxSizeMb": 5
}
```

## What Tables DO We Need to Add?

While we don't need tables to define the modules themselves, we **do** need a place to store the **data the user submits** for those modules (like the actual uploaded file URL, or the benefits they chose).

We have two architectural choices for storing user submissions:

### Approach A: The Flexible JSON Approach (Recommended)
Since onboarding forms change often, we can simply add a `submissionData` JSON field to our existing `UserModuleProgress` table.

```prisma
// Update to existing table
model UserModuleProgress {
  id             String       @id @default(uuid())
  userId         String
  moduleId       String
  status         ModuleStatus
  
  // NEW: Store whatever they submitted here!
  submissionData Json?        
  
  startedAt      DateTime?
  completedAt    DateTime?
}
```
**Why this is great:** 
- If a user uploads an ID, `submissionData` is `{"fileUrl": "https://supabase.../id.jpg"}`. 
- If a user enrolls in benefits, it's `{"health": "Plan A", "dental": "Plan B"}`.
- Zero new tables needed. Highly flexible.

---

### Approach B: The Structured Relational Approach
If DTI requires very strict reporting and validation on specific modules, we might want dedicated tables for the *submissions* (not the modules themselves). 

If we go this route, here are the tables we would create based on your screenshot:

#### 1. File Submissions Table (For Employee ID)
Stores links to files uploaded to Supabase Storage.
```prisma
model UserFileUpload {
  id         String   @id @default(uuid())
  userId     String
  moduleId   String
  fileUrl    String
  fileType   String   // e.g., "GOVERNMENT_ID"
  status     String   // "PENDING_VERIFICATION", "APPROVED", "REJECTED"
  uploadedAt DateTime @default(now())

  user       User             @relation(fields: [userId], references: [id])
  module     OnboardingModule @relation(fields: [moduleId], references: [id])
}
```

#### 2. Benefits Selection Table (For Benefits Enrollment)
If benefits are complex and link to payroll systems, a dedicated table ensures data integrity.
```prisma
model UserBenefitSelection {
  id             String   @id @default(uuid())
  userId         String
  healthPlan     String
  dentalPlan     String
  dependents     Int      @default(0)
  signature      String   // e-signature string or boolean
  submittedAt    DateTime @default(now())

  user           User     @relation(fields: [userId], references: [id])
}
```

## Summary Recommendation
You do **not** need a new table for every module. 

1. Use the existing `OnboardingModule` table with its `content` JSON field to define what the module looks like (Video, File Upload, Form).
2. **Add a `submissionData Json?` field** to the `UserModuleProgress` table. This will handle 95% of your use cases (storing file URLs, quiz answers, and form inputs) without cluttering your database with dozens of tiny, specific tables.
