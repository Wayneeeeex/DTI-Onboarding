# 🏷️ Module Types: Implementation & Strategy

If we want to keep our existing flat structure (avoiding the complex Course/Lesson hierarchy) but still want VLE-like capabilities, the best approach is to add a `type` attribute directly to the `OnboardingModule` table. 

This document explains how to implement this change and lists the types of modules the DTI HR Admin can expect to create.

---

## 1. How to Implement the `type` Attribute

To do this, we simply update our Prisma schema by adding an Enum and a new field to the `OnboardingModule` model.

### Prisma Schema Update
```prisma
// 1. Define the possible types of modules
enum ModuleType {
  VIDEO          // Embedded YouTube/Vimeo or internal video
  DOCUMENT       // PDF viewer (Code of Conduct, Handbooks)
  QUIZ           // Multiple choice comprehension checks
  FILE_UPLOAD    // Requesting documents (Gov ID, PDS)
  FORM           // Text inputs (Emergency Contacts, Surveys)
  TEXT_CONTENT   // Standard rich text (Welcome messages)
  EXTERNAL_LINK  // Links out to PhilHealth, Pag-IBIG, GSIS
}

model OnboardingModule {
  id          String     @id @default(uuid())
  title       String
  description String?
  
  // 2. Add the type field
  type        ModuleType @default(TEXT_CONTENT)
  
  // 3. The content JSON structure changes based on the type above!
  content     Json?      
  
  order       Int
  isArchived  Boolean    @default(false)
  openAt      DateTime?

  progress    UserModuleProgress[]
  // ...
}
```

### How the Frontend Uses This
When the frontend fetches an `OnboardingModule`, it looks at the `type` field to decide **which React component to render**:
- If `type === 'VIDEO'`, render the `<VideoPlayer url={content.url} />` component.
- If `type === 'FILE_UPLOAD'`, render the `<Dropzone accept={content.formats} />` component.
- If `type === 'QUIZ'`, render the `<QuizRunner questions={content.questions} />` component.

---

## 2. Expected Module Types for DTI Onboarding

By adding this `type` field, the Admin dashboard becomes a powerful VLE builder. Here are the specific kinds of modules the Admin will be able to assign to new DTI employees:

### 📹 Video Modules
*Used for orientation and mandatory training that requires visual engagement.*
* **Examples:**
  * Welcome Message from the DTI Secretary or Regional Director.
  * DTI Mission, Vision, and Core Values presentation.
  * Cybersecurity Awareness Training (Mandatory IT video).
* **What `content` holds:** The video URL and duration.

### 📄 Document / Reading Modules
*Used for disseminating official government manuals and policies.*
* **Examples:**
  * The DTI Employee Handbook (PDF).
  * Republic Act No. 6713 (Code of Conduct and Ethical Standards for Public Officials) reading material.
  * Anti-Red Tape Act (ARTA) guidelines.
* **What `content` holds:** The Supabase Storage URL of the PDF document.

### 📝 Action / File Upload Modules
*Used for collecting required HR paperwork digitally.*
* **Examples:**
  * Government ID Submission (Passport, UMID, Driver's License).
  * Signed Non-Disclosure Agreement (NDA) upload.
  * Accomplished Personal Data Sheet (PDS - CSC Form 212).
* **What `content` holds:** Allowed file types (e.g., `['.pdf', '.jpg']`) and max file size.

### 🤔 Interactive Quizzes
*Used to ensure compliance and comprehension of critical policies.*
* **Examples:**
  * Data Privacy Act (DPA) Comprehension Check (Must score 80% to pass).
  * Office Health & Safety Protocol Quiz.
* **What `content` holds:** A JSON array of questions, options, and the correct answer index.

### 📋 Form / Survey Modules
*Used for quick data collection that doesn't require a physical signature.*
* **Examples:**
  * Emergency Contact Information form.
  * ID ID Card Details (Requesting preferred nickname, blood type).
  * Post-Orientation Feedback Survey.
* **What `content` holds:** An array of form fields (e.g., `[{ field: 'bloodType', type: 'text' }]`).

### 🔗 External Link Modules
*Used to direct employees to other government portals to complete their registration.*
* **Examples:**
  * Link to the GSIS Member Portal.
  * Link to PhilHealth / Pag-IBIG online registration.
  * Link to the internal DTI Intranet or HR portal.
* **What `content` holds:** The external URL.
