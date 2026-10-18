# SYSTEM DESIGN AND ARCHITECTURE DOCUMENTATION

**Republic of the Philippines**  
**UNIVERSITY OF SOUTHEASTERN PHILIPPINES**  
*Iñigo St., Bo. Obrero, Davao City 8000*  
*College of Information and Computing / OJT Internship Program*  

---

### **SYSTEM TITLE:**
# DTI 11 Employee Onboarding & Authentication System
*(DTI 11 Onboarding Web Application & Portal)*

**Partner Agency:**  
Department of Trade and Industry — Regional Office XI (DTI Region 11)  
*Mintrade Bldg., Monteverde Ave. cor. Sales St., Davao City*

**Submitted to:**  
**Engr. Francis Louise C. Yap**

**Date of Submission:**  
**OCTOBER 2026**

---

## 1. INTRODUCTION

### 1.1 Purpose
This Software Design Document (SDD) outlines the technical architecture, domain models, workflow mechanisms, and functional specifications of the **DTI 11 Employee Onboarding & Authentication System**. Designed and implemented for the **Department of Trade and Industry – Regional Office XI (DTI Region 11)**, the platform serves as a centralized, role-governed digital infrastructure that digitizes, automates, and accelerates the civil service induction program for newly appointed and transferring government personnel.

Historically, onboarding within regional public sector offices relies on dispersed physical checklists, printed document submissions, manual supervisor coaching logs, and fragmented communications across provincial satellite offices. This platform transitions these conventional manual routines into a unified digital environment. Specifically, the document defines:
1. The multi-tier organizational access hierarchy spanning Employees, Supervisors, HR Administrators, and Developers.
2. The dynamic Phase-Advancement State Machine that sequentially unlocks onboarding stages based on strict completion criteria.
3. The integrated **HeRO AI** retrieval-augmented assistance pipeline delivering real-time Civil Service Commission (CSC) and DTI policy guidance.
4. The automated transactional communication engine ensuring strict compliance deadlines across a multi-year probationary lifecycle.

This document serves as the definitive technical blueprint for system architects, software engineers, civil service human resource practitioners, quality assurance testers, and network administrators responsible for deploying and maintaining the system on DTI 11’s local intranet and on-premise Synology Network-Attached Storage (NAS).

---

### 1.2 Technical Implementation Scope

The platform is designed around a modular, resilient, and airgap-compatible architecture suitable for government agency deployment:

- **Frontend Application Layer:** Developed with **React 18** and **Vite**, utilizing Vanilla CSS design tokens with custom dark/light themes, responsive viewport scaling, and **Lucide React** icon primitives. All client views are compiled into static distribution bundles (`/dist`) served directly by the Express production kernel.
- **Backend Application Kernel:** Built upon **Node.js (Express 5.2.1)**, implementing RESTful API controllers, JWT authentication middlewares, cookie-based session security, and scheduled cron jobs.
- **Data Access & Storage Engine:** Powered by **MySQL 8** accessed via high-throughput, parameterized raw SQL utilizing `mysql2/promise` with dedicated connection pooling. (Prisma ORM is retained for schema declaration and migration tracking, with application queries executing zero-overhead parameterized SQL).
- **Intelligent Knowledge Assistant (HeRO AI):** An independent microservice built with **Python 3.10+ (FastAPI)**, **ChromaDB vector store**, and Retrieval-Augmented Generation (RAG) indexing the official *Civil Service Commission Memorandum Circular No. 04, s. 2020* and DTI Administrative Manuals.
- **Deployment Infrastructure:** Containerized and bare-metal support for on-premise **Synology NAS** servers running behind intranet reverse proxies without external cloud dependencies.

---

### 1.3 Overview

The **DTI 11 Employee Onboarding & Authentication System** provides end-to-end management of an employee's initial career journey within DTI Region XI. The platform bridges three primary organizational stakeholders:
- **New Employees (Inductees):** Guided step-by-step through mandatory orientation phases, digital document uploads (e.g., Personal Data Sheet, Oath of Office, SALN), educational video modules, interactive quizzes, reflective journals, and training attendance requests.
- **Supervisors (Division / Unit Leads):** Empowered with coaching and evaluation hubs, meeting schedulers (e.g., 1-on-1 Orientation with Onboarding Partner), progress oversight dashboards, and leadership training resources.
- **Human Resource Administrators (RO FAD-HR):** Equipped with command-and-control capabilities to provision accounts, audit document uploads with two-way feedback, configure custom meeting categories, administer curriculum modules, monitor regional KPIs, and export survey analytics.

---

### 1.4 Goals and Objectives

1. **Digitize Civil Service Induction:** Eliminate paper-based routing of statutory onboarding documents mandated by CSC and DTI regional policies.
2. **Standardize Onboarding Timelines:** Implement automated phase-gating that enforces structured learning across Day 1, Week 1, Month 1, Month 3, Month 6, and Year 1 milestones.
3. **Enhance Supervisory Oversight:** Connect new personnel with assigned supervisors and peer onboarding partners through structured 1-on-1 coaching interfaces and meeting logs.
4. **Automate Compliance Notifications:** Deploy an automated cron engine to alert employees and HR administrators at critical 30-day, 90-day, 180-day, and 365-day thresholds.
5. **Provide Instant Policy Inquiries:** Offer an on-demand, 24/7 AI onboarding assistant (**HeRO AI**) to answer administrative inquiries regarding employee benefits, leaves, code of conduct, and organizational structure.
6. **Ensure Intranet Security and Data Sovereignty:** Guarantee strict access control and regional network operability through local NAS deployment, bcrypt password hashing, and optional Two-Factor Authentication (2FA).

---

### 1.5 Scope of the Software

The system encapsulates the following major operational capabilities:
- **Authentication & Security:** Secure credential validation, temporary password enforcement, JWT dual-token architecture (Access & Refresh), 2FA verification via one-time passcodes, and an HRIS-integrated password recovery process.
- **Role-Based Access Control (RBAC):** Customized workspaces for `EMPLOYEE`, `SUPERVISOR`, `ADMIN`, and `DEVELOPER` roles.
- **Phase-Gating Engine:** Automated background evaluator (`phaseAdvancement.js`) that recalculates progress upon document reviews, quiz submissions, and meeting completions.
- **Curriculum Management:** Multimedia modules (Video, Document, Quiz, File Upload, Text, External Link) featuring watch-time gates, question bank shuffling, and automatic grading.
- **Coaching & Meeting Hub:** 1-on-1 scheduling matrix, dynamic custom meeting types, supervisor training video carousels, and employee reflective journal entries synced to a personal interactive calendar.
- **Document Verification Pipeline:** Dedicated administrative interface to preview uploads, accept submissions, or issue revisions with contextual feedback remarks.
- **Transactional Communication Engine:** HTML card email dispatch via Nodemailer for account welcoming, review outcomes, milestone alerts, and completion certificates.
- **Analytics & Reporting:** Excel/CSV tabular export of survey responses, completion rates, and divisional progress metrics.

---

### 1.6 Reference Materials

1. **CSC Memorandum Circular No. 04, s. 2020:** Guidelines on the Implementation of the Civil Service Induction Program (CSIP).
2. **DTI Region 11 Human Resource Merit Promotion and Selection Plan (HRMPSB):** Standard operational procedures for regional staff deployment.
3. **Republic Act No. 6713:** Code of Conduct and Ethical Standards for Public Officials and Employees.
4. **Republic Act No. 10173 (Data Privacy Act of 2012):** Standards for processing employee records and personnel files.
5. **DTI 11 Onboarding Application Architectural Repository:** `schema.sql`, `server/server.js`, and `WHAT_IS_NEW_V1.md`.

---

### 1.7 Definitions and Acronyms

| Term / Acronym | Definition |
| :--- | :--- |
| **CSC** | Civil Service Commission, the central human resource management agency of the Philippine government. |
| **DTI** | Department of Trade and Industry, the executive department of the Philippine government tasked with business and trade development. |
| **DTI 11 / Region XI** | DTI Regional Office 11, overseeing Davao City, Davao del Norte, Davao del Sur, Davao Oriental, Davao de Oro, and Davao Occidental. |
| **FAD-HR** | Finance and Administrative Division – Human Resource Unit of DTI Region 11. |
| **HeRO AI** | Human Resource e-Onboarding Artificial Intelligence, the specialized retrieval-augmented chatbot service built for the portal. |
| **HRIS** | Human Resource Information System, the external enterprise management portal of DTI. |
| **JWT** | JSON Web Token, used for stateless, encrypted identity assertions across client and server. |
| **NAS** | Network-Attached Storage, specifically the Synology on-premise hardware hosting the application. |
| **PDS** | Personal Data Sheet (Civil Service Form No. 212, Revised 2017). |
| **RBAC** | Role-Based Access Control, constraining system access based on user credentials. |
| **RAG** | Retrieval-Augmented Generation, combining semantic vector search with language models. |
| **SALN** | Statement of Assets, Liabilities, and Net Worth. |

---

## 2. SYSTEM OVERVIEW, METHODOLOGY, AND LIFE CYCLE

### 2.1 System Overview
The **DTI 11 Employee Onboarding & Authentication System** models the journey of a public servant from their first day of appointment through the conclusion of their first year. The workflow handles four distinct user types:
1. **Employees:** Progress through sequential phases, access onboarding resources, submit required civil service documentation, record daily/weekly reflective journals, and review scheduled coaching dialogues.
2. **Supervisors:** Track assigned supervisees across regional divisions, conduct onboarding conferences, review journal reflections, log coaching notes, and access leadership training content.
3. **Admins (HR Officers):** Register incoming employees, assign supervisors and onboarding buddy partners, configure curriculum phases and modules, approve/reject legal documentary requirements, and monitor division-wide completion rates.
4. **Developers:** System administrators monitoring system health, API endpoints, raw database states, and automated cron task executors.

---

### 2.2 Methodology
The project was engineered using the **Agile Development Methodology** across an intensive **8-week lifecycle (representing ~486 OJT internship hours)**. Agile was selected due to iterative stakeholder reviews with DTI 11 HR personnel, enabling rapid feedback on statutory compliance needs, UI usability adjustments, and hardware deployment constraints on the Synology NAS.

- **Sprint Planning & Retrospectives:** Bi-weekly cycles prioritizing functional increments.
- **Continuous Integration & Local Testing:** Comprehensive automated test suites (`tests/01-auth` through `tests/05-quizzes`) verifying database transactions and state transitions before deployment.
- **User-Centered Refinements:** Feedback sessions resulting in UI adaptations such as single-page minification, intelligent video player wrappers, and instant CSV survey analytics exports.

---

### 2.3 Development Life Cycle

| Phase | Key Activities | Duration | Sprint |
| :--- | :--- | :--- | :--- |
| **Phase 1: Requirements Gathering & Analysis** | Consultations with DTI 11 HR officers; mapping CSC MC No. 04 s. 2020 workflows; compiling statutory document lists; defining data models and security constraints. | Week 1 | Sprint 0 |
| **Phase 2: System Analysis & Architecture Design** | Entity-Relationship modeling (`schema.sql`); designing 4-layer architecture; drafting UI/UX wireframes in dark/light themes; drafting API contracts. | Week 2 | Sprint 1 |
| **Phase 3: Core System Development** | Implementing JWT auth, password hashing, 2FA code generation; building Admin employee management; constructing Phase Advancement State Machine. | Weeks 3–4 | Sprint 2 |
| **Phase 4: Feature Development & AI Integration** | Developing multimedia module viewer and quiz engine; building Supervisor Coaching Hub; setting up HeRO AI FastAPI microservice with ChromaDB embeddings. | Weeks 5–6 | Sprint 3 |
| **Phase 5: Automated Notifications & QA Auditing** | Building transactional email cards; configuring hourly cron milestone alerts; running end-to-end integration test suites (`qa-audit-suite.js`). | Week 7 | Sprint 4 |
| **Phase 6: Deployment & Handover** | Synology NAS container configuration; production compilation; database migration verification; user manual creation and administrative turnover. | Week 8 | Sprint 5 |

---

## 3. SYSTEM ARCHITECTURE

### 3.1 Architectural Design

The system adopts a **Four-Tier Layered Architecture** ensuring complete separation of concerns, high maintainability, local hardware efficiency, and robust data protection:

#### 3.1.1 Presentation Layer
Built using **React 18** and **Vite**:
- **Employee Portal:** Houses the Phase Progress Bar, Urgent Actions Widget, Interactive Calendar, Reflective Journal list with 5-item pagination, and Multimedia Learning Viewer.
- **Supervisor Hub:** Provides real-time supervisee tracking, coaching session booking modals, progress breakdown inspect panels, and leadership video carousels.
- **Admin Command Center:** Offers interactive KPI statistic cards, batch account generation, document verification queues with inline preview/feedback, module editors, and homepage media configurators.

#### 3.1.2 Application Layer
Hosted in **Node.js (Express 5.2.1)**:
- **JWT & RBAC Middleware:** Inspects bearer tokens and HTTP-only cookies, decoding claims and denying unauthorized role operations.
- **Phase Advancement Service:** Evaluates criteria rules on read/write paths, calculating completions and cascading phase promotions without race conditions.
- **Cron Notification Daemon:** Runs scheduled background tasks every hour to trigger milestone emails (30, 90, 180, 365 days).
- **HeRO AI Proxy Controller:** Proxies client chat requests with a 60-second timeout to the Python FastAPI microservice, returning grounded policy responses.

#### 3.1.3 Data Access Layer
Implemented in `server/utils/db.js` using `mysql2/promise`:
- Replaces heavy ORM overhead with raw, parameterized SQL queries (`query()` and `queryOne()`).
- Enforces application-level UUID primary key generation via `genId()` (`crypto.randomUUID()`).
- Configures `dateStrings: true` to prevent timezone serialization corruption across civil service reporting timestamps.

#### 3.1.4 Database Layer
The foundational relational data store implemented on **MySQL 8.0**:
- Tables use InnoDB storage engines with foreign key constraints, cascading deletes where appropriate, and unique indexed lookups.
- Strict data integrity prevents orphaned records when employees or requirements are archived.

---

### 3.2 Decomposition Description

The system is decomposed into nine functional subsystems:
1. **User & Authentication Subsystem:** Dual-token JWT session issuance, bcrypt password hashing, 2FA passcode validation, and HRIS-assisted password recovery.
2. **Phase Advancement Subsystem:** Gating engine evaluating prerequisite criteria (`REQUIREMENT_APPROVED`, `MODULE_COMPLETED`, `MEETING_COMPLETED`, `JOURNAL_MIN_COUNT`) to promote employees across phases automatically.
3. **Requirement & Document Intake Subsystem:** Electronic upload and administrative verification pipeline for statutory CSC/DTI files with two-way feedback comments.
4. **Curriculum & Quiz Subsystem:** Interactive multimedia module delivery (Video, Document, Quiz, File Upload, Text, External Link) with video watch-gates and auto-scoring.
5. **Supervisor Coaching Hub:** 1-on-1 coaching conference scheduler, custom meeting type management (`CustomMeetingType`), and leadership video library.
6. **Notification & Scheduler Daemon:** Hourly cron daemon sending automated HTML emails for account onboarding details, document review status, milestone reminders (1, 3, 6, 12 months), and certificates of completion.
7. **HeRO AI Knowledge Assistant:** Independent Python FastAPI service utilizing ChromaDB vector search over CSC MC No. 04 s. 2020 for real-time onboarding inquiry answering.
8. **Admin Operations & Analytics Subsystem:** Global KPI analytics, dynamic homepage and media asset manager, and tabular survey response export (Excel/CSV).
9. **File Storage Subsystem:** Local directory-backed document vault under `/uploads` with MIME verification and UUID indexing.

---

### 3.3 Design Rationale and Technical Trade-offs

1. **Direct Parameterized SQL vs. Heavy ORM:**
   - *Decision:* Replaced Prisma Client query generation with direct `mysql2/promise` pooled SQL.
   - *Rationale:* Significantly reduces RAM consumption and cold-start latency on memory-constrained Synology NAS hardware while eliminating ORM-induced schema drift bugs.
2. **Self-Contained Express SPA Monolith:**
   - *Decision:* Serving precompiled React static assets (`/dist`) directly from Express with an SPA wildcard fallback.
   - *Rationale:* Allows DTI 11 IT staff to launch the entire system as a single Node.js process listening on port 3000, eliminating the need for complex multi-container reverse proxy orchestrations on the local network.
3. **Decoupled Python AI Microservice:**
   - *Decision:* Isolated the HeRO AI chatbot into a separate FastAPI service with an Express proxy layer.
   - *Rationale:* Ensures that heavy vector search operations and LLM response delays never block the primary Node.js event loop. If the AI service undergoes maintenance or is offline, the primary onboarding portal continues to operate normally with graceful degradation warnings.
4. **Normalized Database Architecture:**
   - *Decision:* Explicit normalization of progress tracking (`UserModuleProgress`, `RequirementSubmission`, `Milestone`).
   - *Rationale:* Prevents concurrency deadlocks when employees submit quizzes while administrators simultaneously approve document uploads.

---

## 4. DATA DESIGN

### 4.1 Data Description
The system’s persistence layer is modeled around the core entities of the public service onboarding workflow: Identity, Educational Modules, Statutory Requirements, Supervisory Engagements, and Phase Transition Criteria.

### 4.2 Data Dictionary (Primary Entities)

- **`User`:** `id` (PK, UUID), `fullName`, `email` (Unique), `employeeId` (Unique), `passwordHash`, `mustChangePassword`, `role` (ENUM: `EMPLOYEE`, `SUPERVISOR`, `ADMIN`, `DEVELOPER`), `supervisorId` (FK), `peerPartnerId` (FK), `division`, `officeLocation`, `createdAt`, `updatedAt`.
- **`OnboardingRecord`:** `id` (PK, UUID), `userId` (FK, Unique), `phaseId` (FK), `startDate`, `completedAt`, `isArchived`.
- **`Phase`:** `id` (PK, UUID), `name` (Unique), `description`, `order`, `isArchived`.
- **`PhaseCriterion`:** `id` (PK, UUID), `phaseId` (FK), `type` (ENUM: `REQUIREMENT_APPROVED`, `MILESTONE_COMPLETED`, `MEETING_COMPLETED`, `JOURNAL_MIN_COUNT`, `MODULE_COMPLETED`), `targetRef`, `minCount`.
- **`Requirement`:** `id` (PK, UUID), `title`, `type` (ENUM: `DOCUMENT_UPLOAD`, `FORM_SUBMISSION`, `MODULE_COMPLETION`, `MEETING_ATTENDANCE`, `EXTERNAL_FORM`), `phaseId` (FK), `moduleId` (FK), `order`, `isArchived`.
- **`RequirementSubmission`:** `id` (PK, UUID), `requirementId` (FK), `userId` (FK), `status` (ENUM: `PENDING`, `APPROVED`, `REJECTED_NEEDS_REVISION`), `filePath`, `feedback`, `submittedAt`, `reviewedAt`.
- **`OnboardingModule`:** `id` (PK, UUID), `title`, `description`, `type` (ENUM: `VIDEO`, `DOCUMENT`, `QUIZ`, `FILE_UPLOAD`, `TEXT_CONTENT`, `EXTERNAL_LINK`), `content` (JSON), `order`, `openAt`, `createdAt`.
- **`UserModuleProgress`:** `id` (PK, UUID), `userId` (FK), `moduleId` (FK), `status` (ENUM: `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`), `watchTimeSecs`, `startedAt`, `completedAt`.
- **`Quiz` & `QuizSubmission`:** `Quiz`: `id`, `title`, `questions` (JSON). `QuizSubmission`: `id`, `quizId`, `userId`, `score`, `passed`, `answers` (JSON), `submittedAt`.
- **`Meeting` & `CustomMeetingType`:** `Meeting`: `id`, `employeeId` (FK), `organizerId` (FK), `meetingType`, `scheduledAt`, `completedAt`, `status`, `notes`. `CustomMeetingType`: `id`, `code` (Unique), `label`, `isSystem`, `createdAt`.
- **`Milestone`:** `id`, `userId` (FK), `type`, `dueAt`, `completedAt`, `reference`, `lastReminderSentAt`.
- **`JournalEntry`:** `id`, `userId` (FK), `content`, `phaseId` (FK), `createdAt`.
- **`SupervisorLearningVideo`:** `id`, `title`, `description`, `videoUrl`, `thumbnailUrl`, `category`, `order`, `createdAt`.
- **`FeedbackResponse`:** `id`, `userId`, `batch`, `answers` (JSON), `submittedAt`.
- **`TwoFactorCode`:** `id`, `userId`, `code`, `expiresAt`, `createdAt`.

---

## 5. REQUIREMENTS TRACEABILITY MATRIX

| Req ID | Functional Requirement Description | Architectural Subsystem | Verification Method |
| :--- | :--- | :--- | :--- |
| **FR-01** | Secure role-based login with encrypted credentials and mandatory password reset on initial entry. | User & Authentication | Automated test `01-auth-and-rbac.test.js` |
| **FR-02** | Automatic phase advancement upon satisfying prerequisite criteria without manual HR phase elevation. | Phase Advancement Engine | Integration test `04-phase-advancement-engine.test.js` |
| **FR-03** | Upload and administrative review of CSC statutory documents with status reflection and feedback. | Requirement & Intake | Automated test `03-requirements-and-supervision.test.js` |
| **FR-04** | Multimedia curriculum delivery with interactive video watch-gates and auto-scored quizzes. | Curriculum & Quizzes | Automated test `05-quizzes-and-trainings.test.js` |
| **FR-05** | Scheduling and documentation of supervisor-employee coaching sessions with dynamic meeting types. | Supervisor Coaching Hub | Automated test `03-requirements-and-supervision.test.js` |
| **FR-06** | Hourly automated scanning of employee milestones and dispatch of compliance reminder emails. | Notification & Scheduler | Full suite `qa-audit-suite.js` |
| **FR-07** | Conversational civil service policy inquiries via RAG-backed HeRO AI assistant with HR fallback. | HeRO AI Assistant | Microservice health check & `heroaiRoutes.js` |
| **FR-08** | Real-time administrative dashboard metrics, custom meeting type management, and survey CSV export. | Admin Operations & Analytics | Unit & UI inspection |
| **FR-09** | On-premise airgap-resilient deployment capability on regional Synology NAS hardware. | Deployment Architecture | NAS deployment runbook verification |

---

## 6. CONCLUSION AND RECOMMENDATIONS

The **DTI 11 Employee Onboarding & Authentication System** successfully transitions the Department of Trade and Industry Regional Office XI from fragmented, physical induction routines to an automated, auditable, and intelligent digital platform. By unifying role-based security, state-machine phase advancement, supervisory coaching, transactional email alerts, and the HeRO AI knowledge assistant into a lightweight, NAS-compatible architecture, the solution provides immediate operational value to public servants and regional administrators alike.
