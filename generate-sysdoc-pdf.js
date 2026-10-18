import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read logo as base64
let dtiLogoB64 = '';
const logoPath = path.join(__dirname, 'src', 'assets', 'logo.png');
if (fs.existsSync(logoPath)) {
  const bytes = fs.readFileSync(logoPath);
  dtiLogoB64 = `data:image/png;base64,${bytes.toString('base64')}`;
}

const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>DTI 11 Employee Onboarding & Authentication System - System Documentation</title>
  <style>
    @page {
      size: letter;
      margin: 22mm 20mm 22mm 20mm;
      @bottom-right {
        content: counter(page);
        font-family: 'Times New Roman', Times, serif;
        font-size: 10pt;
      }
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    body {
      font-family: 'Times New Roman', Times, serif;
      font-size: 12pt;
      line-height: 1.5;
      color: #111;
      margin: 0;
      padding: 0;
      background: #fff;
    }

    /* Page Breaks */
    .page-break {
      page-break-before: always;
      break-before: page;
    }

    .no-break {
      page-break-inside: avoid;
      break-inside: avoid;
    }

    /* Cover Page */
    .cover-container {
      height: 92vh;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
      padding: 40px 20px 20px 20px;
    }

    .cover-header p {
      margin: 3px 0;
      font-size: 13pt;
      letter-spacing: 0.5px;
    }

    .cover-header .inst-name {
      font-weight: bold;
      font-size: 14pt;
    }

    .seal-container {
      margin: 30px auto;
      text-align: center;
    }

    .univ-seal {
      width: 140px;
      height: 140px;
      border-radius: 50%;
      display: inline-block;
      border: 3px solid #8b0000;
      padding: 6px;
      box-shadow: 0 0 4px rgba(0,0,0,0.2);
    }

    .agency-logo {
      height: 90px;
      margin-top: 15px;
      display: block;
      margin-left: auto;
      margin-right: auto;
      object-fit: contain;
    }

    .cover-title-box {
      margin: 40px 0;
    }

    .cover-title {
      font-size: 20pt;
      font-weight: bold;
      text-transform: uppercase;
      margin-bottom: 8px;
      color: #0b1e36;
      line-height: 1.25;
    }

    .cover-subtitle {
      font-size: 13pt;
      font-style: italic;
      color: #333;
    }

    .cover-members {
      margin-top: 40px;
      text-align: center;
    }

    .cover-members h3 {
      font-size: 13pt;
      margin-bottom: 12px;
      font-weight: bold;
    }

    .member-name {
      font-size: 12pt;
      margin: 4px 0;
      line-height: 1.4;
    }

    /* Submission Page */
    .submission-container {
      height: 85vh;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      text-align: center;
    }

    .submission-box {
      margin: auto 0;
    }

    .submission-box p {
      font-size: 13pt;
      margin: 6px 0;
    }

    .adviser-name {
      font-size: 15pt;
      font-weight: bold;
      margin-top: 20px !important;
      margin-bottom: 60px !important;
    }

    .submission-date {
      font-size: 13pt;
      font-weight: bold;
      letter-spacing: 1px;
    }

    /* Academic Content Sections */
    h1 {
      font-size: 15pt;
      text-transform: uppercase;
      font-weight: bold;
      margin-top: 28px;
      margin-bottom: 14px;
      border-bottom: 1.5px solid #222;
      padding-bottom: 4px;
      page-break-after: avoid;
      break-after: avoid;
      color: #0c2340;
    }

    h2 {
      font-size: 13pt;
      font-weight: bold;
      margin-top: 22px;
      margin-bottom: 10px;
      page-break-after: avoid;
      break-after: avoid;
      color: #1a365d;
    }

    h3 {
      font-size: 12pt;
      font-weight: bold;
      margin-top: 16px;
      margin-bottom: 8px;
      page-break-after: avoid;
      break-after: avoid;
    }

    p {
      margin: 8px 0;
      text-align: justify;
      text-justify: inter-word;
      line-height: 1.5;
    }

    ul, ol {
      margin: 8px 0 12px 24px;
      padding: 0;
    }

    li {
      margin-bottom: 5px;
      line-height: 1.45;
      text-align: justify;
    }

    /* Tables */
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 16px 0 20px 0;
      font-size: 10.5pt;
      page-break-inside: auto;
    }

    tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }

    th, td {
      border: 1px solid #333;
      padding: 8px 10px;
      vertical-align: top;
      text-align: left;
    }

    th {
      background-color: #e2e8f0;
      font-weight: bold;
      color: #0f172a;
    }

    /* Callout & Diagrams */
    .diagram-box {
      border: 1.5px solid #cbd5e1;
      background: #f8fafc;
      padding: 14px 18px;
      margin: 16px 0;
      font-family: 'Courier New', Courier, monospace;
      font-size: 9.5pt;
      white-space: pre-wrap;
      border-radius: 4px;
      page-break-inside: avoid;
    }

    .badge {
      display: inline-block;
      padding: 2px 6px;
      font-size: 8.5pt;
      font-weight: bold;
      border-radius: 3px;
      background: #e2e8f0;
      color: #1e293b;
    }
  </style>
</head>
<body>

  <!-- ==================== PAGE 1: TITLE / COVER PAGE ==================== -->
  <div class="cover-container">
    <div class="cover-header">
      <p>Republic of the Philippines</p>
      <p class="inst-name">UNIVERSITY OF SOUTHEASTERN PHILIPPINES</p>
      <p>College of Information and Computing</p>
      <p>Iñigo St., Bo. Obrero, Davao City 8000</p>
    </div>

    <div class="seal-container">
      <!-- USeP Official Seal Vector Representation -->
      <svg class="univ-seal" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="#8B0000" stroke="#FFD700" stroke-width="2.5"/>
        <circle cx="50" cy="50" r="38" fill="#FFF8DC" stroke="#8B0000" stroke-width="1.5"/>
        <path d="M50 16 L53 23 L60 23 L55 28 L57 35 L50 31 L43 35 L45 28 L40 23 L47 23 Z" fill="#FFD700" stroke="#8B0000" stroke-width="0.5"/>
        <text x="50" y="52" font-family="'Times New Roman', serif" font-size="7.5" font-weight="bold" fill="#8B0000" text-anchor="middle">USeP</text>
        <path d="M35 58 Q50 50 65 58 L63 76 Q50 84 37 76 Z" fill="#FFD700" stroke="#8B0000" stroke-width="1"/>
        <text x="50" y="70" font-family="'Times New Roman', serif" font-size="5.5" font-weight="bold" fill="#8B0000" text-anchor="middle">1978</text>
      </svg>
      ${dtiLogoB64 ? `<img src="${dtiLogoB64}" class="agency-logo" alt="DTI Region XI Logo" />` : ''}
    </div>

    <div class="cover-title-box">
      <div class="cover-title">DTI 11 Employee Onboarding &<br>Authentication System</div>
      <div class="cover-subtitle">A Centralized Digital Induction and Compliance Monitoring Platform<br>for the Department of Trade and Industry – Regional Office XI</div>
    </div>

    <div class="cover-members">
      <h3>Project Proponents:</h3>
      <p class="member-name"><b>Software Development & Systems Engineering Team</b></p>
      <p class="member-name">DTI Region 11 Onboarding Project Group</p>
      <p class="member-name">Bachelor of Science in Information Technology / Computer Science</p>
    </div>
  </div>

  <!-- ==================== PAGE 2: SUBMISSION PAGE ==================== -->
  <div class="page-break submission-container">
    <div class="submission-box">
      <p>Submitted to:</p>
      <p class="adviser-name">Engr. Francis Louise C. Yap</p>
      <p>In partial fulfillment of the requirements for the</p>
      <p><b>On-the-Job Training (OJT) / Software Capstone Project</b></p>
      <br><br><br>
      <p class="submission-date">OCTOBER 2026</p>
    </div>
  </div>

  <!-- ==================== PAGE 3: INTRODUCTION ==================== -->
  <div class="page-break">
    <h1>1. Introduction</h1>

    <h2>1.1 Purpose</h2>
    <p>
      This software design document outlines the system architecture, design specifications, and implementation mechanics of the <b>DTI 11 Employee Onboarding & Authentication System</b>, an enterprise web application designed to digitize, monitor, and automate the civil service induction program of the <b>Department of Trade and Industry – Regional Office XI (DTI Region 11)</b>. The system transitions manual, paper-reliant onboarding checklists, fragmented supervisor evaluations, and physically signed document workflows into a unified, secure digital environment.
    </p>
    <p>
      The platform addresses the operational requirements of regional personnel induction, providing structured digital pathways for newly appointed and transferring civil servants, assigned division supervisors, onboarding peer partners, and Human Resource administrators under the Finance and Administrative Division (RO FAD-HR). Specifically, this document details the organizational access hierarchy, the dynamic multi-criteria Phase Advancement State Machine, curriculum delivery with interactive video watch-gates, supervisory coaching schedules, and the integrated <b>HeRO AI</b> retrieval-augmented policy assistance engine.
    </p>
    <p>
      This document serves as the technical reference for software engineers, database administrators, civil service human resource practitioners, and quality assurance personnel responsible for maintaining, auditing, and scaling the system on DTI 11's on-premise local intranet and Network-Attached Storage (NAS) infrastructure.
    </p>

    <h2>1.2 Technical Implementation Scope</h2>
    <p>
      The software architecture is engineered to run resiliently on government local area networks (LAN) and on-premise hardware without mandatory cloud dependencies:
    </p>
    <ul>
      <li><b>Presentation & Frontend Layer:</b> Built upon <b>React 18</b> and <b>Vite</b>, employing Vanilla CSS design tokens with support for dark/light interface themes, responsive layout matrices, and <b>Lucide React</b> iconography. Production assets are precompiled into static distribution files (<code>/dist</code>) served directly by the Express kernel.</li>
      <li><b>Application & Server Environment:</b> Powered by <b>Node.js (Express 5.2.1)</b> serving RESTful API routes, stateless dual-token JSON Web Token (JWT) authentication, cookie-based session security, and scheduled cron automation daemons.</li>
      <li><b>Data Access & Database Layer:</b> Persistent state management is backed by a <b>MySQL 8</b> relational database. Query execution is conducted via high-throughput, parameterized raw SQL utilizing <code>mysql2/promise</code> with dedicated connection pooling, preventing ORM overhead and eliminating database deadlocks.</li>
      <li><b>Artificial Intelligence Microservice (HeRO AI):</b> Decoupled intelligent assistant built with <b>Python (FastAPI)</b> and a <b>ChromaDB vector store</b>, employing Retrieval-Augmented Generation (RAG) over Civil Service Commission (CSC) and DTI regional administrative manuals.</li>
    </ul>

    <h2>1.3 Overview</h2>
    <p>
      The <b>DTI 11 Employee Onboarding & Authentication System</b> is a role-governed web application designed to administer the complete lifecycle of a public servant's induction journey. Spanning the initial Day 1 welcome through the 1-year mark, the system establishes a standardized, equitable, and transparent onboarding experience across all regional divisions (including Consumer Protection, Business Development, and Finance/Admin).
    </p>
    <p>
      The system categorizes users into four primary roles: <b>Employees</b>, <b>Supervisors</b>, <b>HR Administrators</b>, and <b>Developers</b>. Employees utilize the portal to complete multimedia curriculum modules, upload statutory compliance documents (e.g., Personal Data Sheet, Oath of Office, SALN), log daily/weekly reflective journals, and review scheduled coaching sessions. Supervisors track assigned supervisees, schedule 1-on-1 dialogues, record coaching notes, and access leadership training carousels. Administrators manage account provisioning, audit document uploads with two-way feedback, configure custom meeting categories, oversee curriculum phases, and export divisional analytics to Excel/CSV.
    </p>
  </div>

  <!-- ==================== PAGE 4: GOALS, SCOPE & ACRONYMS ==================== -->
  <div class="page-break">
    <h2>1.4 Goals and Objectives</h2>
    <ul>
      <li><b>Digitize Civil Service Induction:</b> Transition statutory document submission, review, and verification from physical paper routing to a validated electronic repository.</li>
      <li><b>Automate Milestone Progression:</b> Implement an automated Phase Advancement Engine that evaluates criteria across quizzes, file approvals, and meetings, eliminating manual HR intervention.</li>
      <li><b>Strengthen Supervisory Coaching:</b> Standardize and monitor 1-on-1 dialogue sessions between inductees, assigned supervisors, and designated peer onboarding partners.</li>
      <li><b>Ensure Multi-Year Compliance:</b> Deploy automated scheduled cron notifications alerting employees at 30-day, 90-day, 180-day, and 365-day milestones.</li>
      <li><b>Deliver 24/7 Policy Inquiries:</b> Provide an integrated AI conversational assistant (HeRO AI) indexing CSC rules, leave entitlements, and ethical codes with human HR fallback.</li>
      <li><b>Guarantee Data Sovereignty:</b> Deploy on an airgap-capable on-premise Synology NAS ensuring full compliance with Republic Act No. 10173 (Data Privacy Act of 2012).</li>
    </ul>

    <h2>1.5 Scope of the Software</h2>
    <p>
      The system encompasses the following core operational modules:
    </p>
    <ul>
      <li>User authentication with bcrypt hashing, forced initial password updates, and Two-Factor Authentication (2FA).</li>
      <li>Role-Based Access Control (RBAC) customized for Employees, Supervisors, Administrators, and Developers.</li>
      <li>Multimedia curriculum modules (Video, Document, Quiz, File Upload, Text, External Link) with video watch-gates.</li>
      <li>Dynamic quiz assessment engine with randomized question sets, passing mark enforcement, and automated scoring.</li>
      <li>Document verification pipeline featuring live file preview, status toggling, and administrative feedback remarks.</li>
      <li>Supervisory coaching management supporting customizable meeting types and supervisor leadership video carousels.</li>
      <li>Reflective journal notebook with 5-item pagination and interactive personal calendar synchronization.</li>
      <li>Automated transactional email notifications for onboarding account creation, review decisions, and completion certificates.</li>
      <li>HeRO AI chatbot with semantic document retrieval over CSC MC No. 04 s. 2020.</li>
    </ul>

    <h2>1.6 Reference Materials</h2>
    <ol>
      <li><b>Civil Service Commission (CSC) Memorandum Circular No. 04, s. 2020:</b> Revised Guidelines on the Implementation of the Civil Service Induction Program (CSIP).</li>
      <li><b>Republic Act No. 6713:</b> Code of Conduct and Ethical Standards for Public Officials and Employees.</li>
      <li><b>Republic Act No. 10173:</b> Data Privacy Act of 2012 and its Implementing Rules and Regulations.</li>
      <li><b>DTI Region 11 Strategic Onboarding Policy Guidelines:</b> Internal guidelines governing newly hired and promoted staff.</li>
    </ol>

    <h2>1.7 Definitions and Acronyms</h2>
    <table>
      <thead>
        <tr>
          <th style="width: 25%;">Term / Acronym</th>
          <th style="width: 75%;">Definition</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><b>CSC</b></td>
          <td>Civil Service Commission, the constitutional central human resource management agency of the Philippine Government.</td>
        </tr>
        <tr>
          <td><b>CSIP</b></td>
          <td>Civil Service Induction Program, mandated orientation and development curriculum for newly recruited public servants.</td>
        </tr>
        <tr>
          <td><b>DTI Region XI</b></td>
          <td>Department of Trade and Industry Regional Office 11, serving Davao City, Davao del Norte, Davao del Sur, Davao Oriental, Davao de Oro, and Davao Occidental.</td>
        </tr>
        <tr>
          <td><b>FAD-HR</b></td>
          <td>Finance and Administrative Division – Human Resource Unit of DTI Region 11.</td>
        </tr>
        <tr>
          <td><b>HeRO AI</b></td>
          <td>Human Resource e-Onboarding Artificial Intelligence, the specialized retrieval-augmented chatbot service built for the portal.</td>
        </tr>
        <tr>
          <td><b>HRIS</b></td>
          <td>Human Resource Information System, DTI's national enterprise portal used for attendance, payroll, and formal requests.</td>
        </tr>
        <tr>
          <td><b>JWT</b></td>
          <td>JSON Web Token, compact and self-contained standard for securely transmitting encrypted identity claims.</td>
        </tr>
        <tr>
          <td><b>NAS</b></td>
          <td>Network-Attached Storage, dedicated local on-premise hardware (Synology) running the platform within the regional intranet.</td>
        </tr>
        <tr>
          <td><b>PDS</b></td>
          <td>Personal Data Sheet (Civil Service Form No. 212, Revised 2017), the sworn personal record document of public officials.</td>
        </tr>
        <tr>
          <td><b>RAG</b></td>
          <td>Retrieval-Augmented Generation, combining semantic vector search with language models to produce grounded policy answers.</td>
        </tr>
        <tr>
          <td><b>RBAC</b></td>
          <td>Role-Based Access Control, security restriction mechanism granting system capabilities according to job classification.</td>
        </tr>
        <tr>
          <td><b>SALN</b></td>
          <td>Statement of Assets, Liabilities, and Net Worth, annual statutory asset declaration required of all public servants.</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== PAGE 5: METHODOLOGY & LIFECYCLE ==================== -->
  <div class="page-break">
    <h1>2. System Overview, Methodology, and Life Cycle</h1>

    <h2>2.1 System Overview</h2>
    <p>
      The <b>DTI 11 Employee Onboarding & Authentication System</b> orchestrates the end-to-end journey of an employee entering public service. When an employee is appointed, HR provisions their account. The employee receives a welcome email containing login credentials, performs a mandatory first-time password update, and is greeted by their personalized onboarding dashboard.
    </p>
    <p>
      The employee moves through structured stages (Phases), each containing specific documentary requirements, instructional modules, coaching appointments, and reflective journal entries. The Phase Advancement State Machine monitors their actions in real time: as requirements are verified and quizzes passed, the employee is automatically advanced to the next phase until achieving 100% completion, at which point an official <b>Certificate of Completion</b> is generated.
    </p>

    <h2>2.2 Methodology</h2>
    <p>
      The system was developed utilizing the <b>Agile Software Development Methodology</b> across an intensive <b>8-week lifecycle (approximately 486 required OJT internship hours)</b>. Agile was selected to enable iterative prototyping and immediate stakeholder feedback from DTI 11 HR officers and regional supervisors.
    </p>
    <p>
      Development was partitioned into 1-to-2 week sprints. Automated testing was embedded into each iteration (verifying authentication, phase gating, document verification, and quiz scoring) to guarantee zero regression and ensure compatibility with on-premise NAS deployment.
    </p>

    <h2>2.3 Software Development Life Cycle</h2>
    <table>
      <thead>
        <tr>
          <th style="width: 22%;">Phase</th>
          <th style="width: 48%;">Activities</th>
          <th style="width: 15%;">Duration</th>
          <th style="width: 15%;">Sprint</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><b>Requirements Analysis & Planning</b></td>
          <td>Consultations with DTI 11 HR; mapping CSC MC No. 04 s. 2020 workflows; compiling statutory document lists; defining data privacy models and user roles.</td>
          <td>Week 1</td>
          <td>Sprint 0<br>(Planning)</td>
        </tr>
        <tr>
          <td><b>System Analysis & Architecture Design</b></td>
          <td>Entity-Relationship modeling; 4-layer architecture design; drafting REST API contracts; UI/UX wireframing for role dashboards in dark/light modes.</td>
          <td>Week 2</td>
          <td>Sprint 1</td>
        </tr>
        <tr>
          <td><b>Core System Development</b></td>
          <td>Implementing JWT authentication, bcrypt hashing, and 2FA; constructing the Phase Advancement State Machine; building employee provisioning.</td>
          <td>Weeks 3–4</td>
          <td>Sprint 2</td>
        </tr>
        <tr>
          <td><b>Feature Development & AI Integration</b></td>
          <td>Building multimedia module viewer with video watch-gates; quiz scoring engine; supervisor coaching hub; HeRO AI FastAPI microservice with ChromaDB.</td>
          <td>Weeks 5–6</td>
          <td>Sprint 3</td>
        </tr>
        <tr>
          <td><b>Testing & Quality Assurance</b></td>
          <td>Executing end-to-end audit suites (<code>qa-audit-suite.js</code>); testing milestone cron alerts; resolving progress calculation glitches; security penetration review.</td>
          <td>Week 7</td>
          <td>Sprint 4</td>
        </tr>
        <tr>
          <td><b>Deployment & Handover</b></td>
          <td>Synology NAS container configuration; production compilation; database migration verification; preparing user manuals and administrative turnover.</td>
          <td>Week 8</td>
          <td>Sprint 5</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== PAGE 6: SYSTEM ARCHITECTURE ==================== -->
  <div class="page-break">
    <h1>3. System Architecture</h1>

    <h2>3.1 Architectural Design</h2>
    <p>
      The system implements a <b>Four-Tier Layered Architecture</b> ensuring modularity, security, auditability, and optimal resource utilization on local NAS hardware:
    </p>

    <div class="diagram-box">
+-----------------------------------------------------------------------------------+
|                              PRESENTATION LAYER                                   |
|   React 18 + Vite | Vanilla CSS Design Tokens | Lucide React Icons                |
|   Dashboards: Employee Portal | Supervisor Hub | Admin Command Center | Dev Tools  |
+-----------------------------------------------------------------------------------+
                                         |  HTTP / REST (JSON)
+-----------------------------------------------------------------------------------+
|                              APPLICATION LAYER                                    |
|   Node.js (Express 5.2.1) REST API Kernel                                         |
|   - Auth & Session Controller (JWT Dual-Token / 2FA)                              |
|   - Phase Advancement Engine (Finite-State Cascading Evaluator)                   |
|   - Notification Engine & Hourly Milestone Cron Daemon                            |
|   - HeRO AI FastAPI Gateway (Reverse Proxy to Python RAG Microservice)            |
+-----------------------------------------------------------------------------------+
                                         |  Parameterized SQL
+-----------------------------------------------------------------------------------+
|                              DATA ACCESS LAYER                                    |
|   mysql2/promise Connection Pool (server/utils/db.js)                             |
|   - Application-level genId() UUID primary keys | dateStrings preservation        |
|   - Strict parameter binding | SQL Injection prevention                           |
+-----------------------------------------------------------------------------------+
                                         |  TCP / UNIX Socket
+-----------------------------------------------------------------------------------+
|                               DATABASE LAYER                                      |
|   MySQL 8 Relational Database (Synology NAS / Localhost)                          |
|   Persistent Storage for Users, Modules, Checklists, Meetings & Milestones        |
+-----------------------------------------------------------------------------------+
    </div>

    <h3>3.1.1 Presentation Layer</h3>
    <p>
      The topmost layer delivers role-based Single Page Application (SPA) experiences built with React 18:
    </p>
    <ul>
      <li><b>Employee Dashboard:</b> Provides milestone progress meters, an Urgent Actions widget with days-elapsed counter, 5-item paginated journal entries, video watch-gates, and an interactive synchronized calendar.</li>
      <li><b>Supervisor Hub:</b> Facilitates supervisee monitoring across regional divisions, 1-on-1 coaching scheduling, notes logging, and a leadership video library.</li>
      <li><b>Admin Command Center:</b> Houses clickable KPI cards, account batch provisioning, inline document preview and verification queues, module editors, and feedback survey CSV export.</li>
    </ul>

    <h3>3.1.2 Application Layer</h3>
    <p>
      The core processing engine handles business logic, security policies, and background automation:
    </p>
    <ul>
      <li><b>JWT & RBAC Middleware:</b> Validates encrypted bearer tokens and HTTP-only cookies, enforcing role restrictions.</li>
      <li><b>Phase Advancement Service (<code>phaseAdvancement.js</code>):</b> Cascading state evaluator that checks completion criteria without infinite recursion loops (guarded by <code>MAX_CASCADE_DEPTH = 20</code>).</li>
      <li><b>Milestone Cron Daemon:</b> Background scheduler scanning employee start dates hourly and issuing automated 1-month, 3-month, 6-month, and 1-year compliance reminder emails.</li>
      <li><b>HeRO AI Proxy:</b> 60-second timeout gateway connecting client chat prompts to the Python FastAPI microservice.</li>
    </ul>

    <h3>3.1.3 Data Access Layer</h3>
    <p>
      Utilizes <code>mysql2/promise</code> pooled connections with <code>dateStrings: true</code>, ensuring high-throughput query execution and preserving exact Philippine Standard Time timestamps without timezone translation errors.
    </p>

    <h3>3.1.4 Database Layer</h3>
    <p>
      MySQL 8 relational engine enforcing relational integrity, foreign key constraints, unique indexing, and transactional consistency.
    </p>
  </div>

  <!-- ==================== PAGE 7: SUBSYSTEMS & DESIGN RATIONALE ==================== -->
  <div class="page-break">
    <h2>3.2 Functional Description of Subsystems</h2>
    <ol>
      <li><b>User & Authentication Subsystem:</b> Secure registration, bcrypt password hashing, dual JWT token rotation, 2FA numeric verification, forced initial password update, and HRIS-assisted password recovery.</li>
      <li><b>Phase Advancement Subsystem:</b> Central operational engine evaluating completion rules (<code>REQUIREMENT_APPROVED</code>, <code>MODULE_COMPLETED</code>, <code>MEETING_COMPLETED</code>, <code>JOURNAL_MIN_COUNT</code>) and triggering automatic promotions and certificate issuance.</li>
      <li><b>Statutory Requirement & Document Intake Subsystem:</b> Handles multi-format file uploads (PDF, DOCX, PNG) with dual-state administrative verification (Approved, Rejected with feedback remarks).</li>
      <li><b>Curriculum & Digital Quiz Subsystem:</b> Delivers structured multimedia lessons, video watch-time gates, and auto-scoring quizzes with randomized question orders and passing mark requirements.</li>
      <li><b>Supervisor Coaching & Mentoring Hub:</b> Manages 1-on-1 meeting scheduling, dynamic meeting type configuration (<code>CustomMeetingType</code>), and supervisor video training carousels.</li>
      <li><b>Milestone Notification & Automation Daemon:</b> Hourly cron engine triggering responsive HTML emails for welcome credentials, document review outcomes, compliance reminders, and completion honors.</li>
      <li><b>HeRO AI Knowledge Assistant Subsystem:</b> FastAPI microservice utilizing ChromaDB vector search over CSC MC No. 04 s. 2020 for grounded conversational onboarding inquiries.</li>
      <li><b>System Administration & Analytics Subsystem:</b> Regional KPI analytics, homepage media configuration, and tabular survey response export to Excel/CSV.</li>
      <li><b>File Storage Subsystem:</b> Secure server-side document storage under <code>/uploads</code> with MIME validation and UUID file hashing.</li>
    </ol>

    <h2>3.3 Design Rationale and Critical Trade-offs</h2>
    <ul>
      <li><b>Raw Parameterized SQL vs. Heavy ORM:</b> The team selected <code>mysql2/promise</code> raw parameterized SQL over heavy ORM layers (such as Prisma Client) to dramatically reduce RAM footprint and eliminate cold-start lag on resource-constrained Synology NAS hardware.</li>
      <li><b>Unified Express SPA Monolith:</b> Precompiling React into static bundles (<code>/dist</code>) served directly by Express enables DTI 11 IT administrators to deploy the entire application via a single Node.js process listening on port 3000, eliminating complex reverse proxy configurations.</li>
      <li><b>Decoupled AI Microservice:</b> Isolating HeRO AI into a standalone FastAPI Python service ensures that intensive vector search operations and language model processing do not block the Node.js event loop. If the AI service is offline, the primary onboarding portal continues to function smoothly.</li>
      <li><b>Normalized Tracking Tables:</b> Progress tracking is normalized into distinct tables (<code>UserModuleProgress</code>, <code>RequirementSubmission</code>, <code>Milestone</code>), eliminating database write-locks when multiple users submit records concurrently.</li>
    </ul>

    <h2>3.4 Functional Process Flow</h2>
    <div class="diagram-box">
1. Account Provisioning  --> HR Admin registers new employee; System dispatches welcome email.
2. Security Validation   --> Inductee logs in, inputs 2FA code, and updates temporary password.
3. Phase Initialization  --> System initializes OnboardingRecord set to Phase 1 (Day 1 Welcome).
4. Learning & Quizzes    --> Inductee views modules, passes quizzes, and unlocks requirements.
5. Document Upload       --> Inductee uploads CSC statutory files (PDS, Oath of Office, SALN).
6. Admin Verification    --> HR Admin inspects document: Approves or Rejects with feedback notes.
7. Coaching Dialogue     --> Inductee attends 1-on-1 supervisor session and logs reflective journal.
8. Phase Advancement     --> State Machine checks criteria; upon 100% completion, unlocks next Phase.
9. Program Graduation    --> Final Phase completed; Certificate of Completion issued via email.
    </div>
  </div>

  <!-- ==================== PAGE 8: DATA DESIGN & DATA DICTIONARY ==================== -->
  <div class="page-break">
    <h1>4. Data Design</h1>

    <h2>4.1 Data Description</h2>
    <p>
      The persistence model is structured around civil service onboarding entities: Personnel Identity, Phases, Criteria Rules, Statutory Requirements, Submissions, Curriculum Modules, Quizzes, Meetings, and Feedback Responses.
    </p>

    <h2>4.2 Data Dictionary (Core Entities)</h2>

    <h3>Table: <code>User</code></h3>
    <table>
      <thead>
        <tr>
          <th style="width: 25%;">Column</th>
          <th style="width: 25%;">Type</th>
          <th style="width: 15%;">Nullable</th>
          <th style="width: 35%;">Description</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>id</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Primary Key (Application UUID)</td>
        </tr>
        <tr>
          <td><code>fullName</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Complete official name of employee</td>
        </tr>
        <tr>
          <td><code>email</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Unique agency / corporate email address</td>
        </tr>
        <tr>
          <td><code>employeeId</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Unique regional civil service employee ID</td>
        </tr>
        <tr>
          <td><code>passwordHash</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Bcrypt-hashed password string</td>
        </tr>
        <tr>
          <td><code>mustChangePassword</code></td>
          <td>BOOLEAN</td>
          <td>No</td>
          <td>Forces password reset on first login</td>
        </tr>
        <tr>
          <td><code>role</code></td>
          <td>ENUM</td>
          <td>No</td>
          <td><code>EMPLOYEE</code>, <code>SUPERVISOR</code>, <code>ADMIN</code>, <code>DEVELOPER</code></td>
        </tr>
        <tr>
          <td><code>supervisorId</code></td>
          <td>VARCHAR(191)</td>
          <td>Yes</td>
          <td>FK referencing assigned supervisor User.id</td>
        </tr>
        <tr>
          <td><code>peerPartnerId</code></td>
          <td>VARCHAR(191)</td>
          <td>Yes</td>
          <td>FK referencing assigned buddy partner User.id</td>
        </tr>
        <tr>
          <td><code>division</code></td>
          <td>VARCHAR(191)</td>
          <td>Yes</td>
          <td>Operating division (CPD, BDD, FAD, ORD)</td>
        </tr>
        <tr>
          <td><code>officeLocation</code></td>
          <td>VARCHAR(191)</td>
          <td>Yes</td>
          <td>Regional office or provincial satellite office</td>
        </tr>
      </tbody>
    </table>

    <h3>Table: <code>OnboardingRecord</code></h3>
    <table>
      <thead>
        <tr>
          <th style="width: 25%;">Column</th>
          <th style="width: 25%;">Type</th>
          <th style="width: 15%;">Nullable</th>
          <th style="width: 35%;">Description</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>id</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Primary Key (Application UUID)</td>
        </tr>
        <tr>
          <td><code>userId</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Unique FK referencing User.id</td>
        </tr>
        <tr>
          <td><code>phaseId</code></td>
          <td>VARCHAR(191)</td>
          <td>Yes</td>
          <td>FK referencing current active Phase.id</td>
        </tr>
        <tr>
          <td><code>startDate</code></td>
          <td>DATETIME(3)</td>
          <td>No</td>
          <td>Official appointment / orientation start date</td>
        </tr>
        <tr>
          <td><code>completedAt</code></td>
          <td>DATETIME(3)</td>
          <td>Yes</td>
          <td>Timestamp of 100% program completion</td>
        </tr>
      </tbody>
    </table>

    <h3>Table: <code>RequirementSubmission</code></h3>
    <table>
      <thead>
        <tr>
          <th style="width: 25%;">Column</th>
          <th style="width: 25%;">Type</th>
          <th style="width: 15%;">Nullable</th>
          <th style="width: 35%;">Description</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>id</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>Primary Key (Application UUID)</td>
        </tr>
        <tr>
          <td><code>requirementId</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>FK referencing Requirement.id</td>
        </tr>
        <tr>
          <td><code>userId</code></td>
          <td>VARCHAR(191)</td>
          <td>No</td>
          <td>FK referencing submitting User.id</td>
        </tr>
        <tr>
          <td><code>status</code></td>
          <td>ENUM</td>
          <td>No</td>
          <td><code>PENDING</code>, <code>APPROVED</code>, <code>REJECTED_NEEDS_REVISION</code></td>
        </tr>
        <tr>
          <td><code>filePath</code></td>
          <td>VARCHAR(191)</td>
          <td>Yes</td>
          <td>Local filesystem storage path under /uploads</td>
        </tr>
        <tr>
          <td><code>feedback</code></td>
          <td>VARCHAR(191)</td>
          <td>Yes</td>
          <td>HR administrator comments upon rejection</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== PAGE 9: REQUIREMENTS TRACEABILITY MATRIX & CONCLUSION ==================== -->
  <div class="page-break">
    <h1>5. Requirements Traceability Matrix</h1>
    <table>
      <thead>
        <tr>
          <th style="width: 12%;">Req ID</th>
          <th style="width: 38%;">Functional Requirement Description</th>
          <th style="width: 25%;">Subsystem</th>
          <th style="width: 25%;">Verification Method</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><b>FR-01</b></td>
          <td>Role-based secure authentication with bcrypt password hashing, 2FA verification, and mandatory first-login password change.</td>
          <td>User & Authentication</td>
          <td>Automated test <code>01-auth-and-rbac.test.js</code></td>
        </tr>
        <tr>
          <td><b>FR-02</b></td>
          <td>Automated phase gating advancing employees sequentially based on multi-criteria completion without manual HR elevation.</td>
          <td>Phase Advancement Engine</td>
          <td>Automated test <code>04-phase-advancement-engine.test.js</code></td>
        </tr>
        <tr>
          <td><b>FR-03</b></td>
          <td>Electronic upload and administrative verification of statutory civil service documents with status badges and feedback remarks.</td>
          <td>Requirement & Intake</td>
          <td>Automated test <code>03-requirements-and-supervision.test.js</code></td>
        </tr>
        <tr>
          <td><b>FR-04</b></td>
          <td>Curriculum delivery with minimum video watch-gates and auto-scored quizzes enforcing passing grade requirements.</td>
          <td>Curriculum & Quizzes</td>
          <td>Automated test <code>05-quizzes-and-trainings.test.js</code></td>
        </tr>
        <tr>
          <td><b>FR-05</b></td>
          <td>1-on-1 supervisor coaching scheduler, custom meeting type management, and supervisor training video carousels.</td>
          <td>Supervisor Coaching Hub</td>
          <td>Automated test <code>03-requirements-and-supervision.test.js</code></td>
        </tr>
        <tr>
          <td><b>FR-06</b></td>
          <td>Hourly cron scanning of employee milestones and dispatch of compliance reminder emails at 1, 3, 6, and 12 months.</td>
          <td>Notification & Scheduler</td>
          <td>Audit test <code>qa-audit-suite.js</code></td>
        </tr>
        <tr>
          <td><b>FR-07</b></td>
          <td>RAG-backed conversational inquiry answering regarding CSC MC No. 04 s. 2020 via the HeRO AI assistant with human fallback.</td>
          <td>HeRO AI Knowledge Assistant</td>
          <td>FastAPI endpoint test & <code>heroaiRoutes.js</code></td>
        </tr>
        <tr>
          <td><b>FR-08</b></td>
          <td>Clickable KPI metrics, homepage video configurator, and instant tabular Excel/CSV export of employee feedback surveys.</td>
          <td>Admin Operations & Analytics</td>
          <td>Component test & UI validation</td>
        </tr>
        <tr>
          <td><b>FR-09</b></td>
          <td>On-premise airgap-resilient operation on Synology NAS hardware with parameterized raw SQL pooling.</td>
          <td>Deployment Architecture</td>
          <td>NAS deployment runbook verification</td>
        </tr>
      </tbody>
    </table>

    <h1>6. Conclusion and Recommendations</h1>
    <p>
      The <b>DTI 11 Employee Onboarding & Authentication System</b> transitions the Department of Trade and Industry – Regional Office XI from legacy, fragmented induction procedures into a unified, secure, and intelligent digital environment. By integrating multi-criteria phase gating, statutory document auditing, structured supervisory coaching, automated milestone reminders, and the HeRO AI policy assistant into a lightweight, NAS-optimized architecture, the system establishes a new standard for civil service onboarding excellence in Region XI.
    </p>

    <h3>Future Recommendations:</h3>
    <ol>
      <li><b>Bi-Directional HRIS Synchronization:</b> Establish automated REST API data synchronizers between the onboarding portal and DTI's national enterprise HRIS to streamline employee master records.</li>
      <li><b>Progressive Web App (PWA) Offline Capabilities:</b> Implement offline client-side service workers enabling personnel deployed in provincial field offices with intermittent connectivity to access instructional guides and write offline reflective journals.</li>
      <li><b>Automated Coaching Speech Summarization:</b> Integrate speech-to-text models within HeRO AI to automatically summarize verbal 1-on-1 coaching conferences into approved action item checklists.</li>
    </ol>
  </div>

</body>
</html>
`;

// 1. Write the HTML file
const htmlPath = path.join(__dirname, 'docs', 'DTI11-System-Documentation-Paper.html');
fs.writeFileSync(htmlPath, htmlContent, 'utf8');
console.log(`[OK] Generated printable HTML document at: ${htmlPath}`);

// 2. Generate PDF via Edge headless
const pdfPath = path.join(__dirname, 'DTI11_System_Documentation_Paper.pdf');
const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const tempUserDataDir = path.join(process.env.TEMP || 'C:\\temp', 'edge-pdf-gen-' + Date.now());

try {
  console.log(`[...] Generating PDF via Microsoft Edge headless print-to-pdf...`);
  const cmd = `"${edgePath}" --headless --disable-gpu --no-sandbox --user-data-dir="${tempUserDataDir}" --no-pdf-header-footer --print-to-pdf="${pdfPath}" "file:///${htmlPath.replace(/\\\\/g, '/')}"`;
  execSync(cmd, { stdio: 'inherit' });

  if (fs.existsSync(pdfPath)) {
    const stats = fs.statSync(pdfPath);
    console.log(`[SUCCESS] PDF generated successfully!`);
    console.log(`[INFO] Path: ${pdfPath}`);
    console.log(`[INFO] Size: ${stats.size} bytes (${(stats.size / 1024).toFixed(1)} KB)`);
  } else {
    console.error(`[ERROR] PDF file was not created.`);
  }
} catch (err) {
  console.error(`[ERROR] Failed to execute Edge print-to-pdf:`, err.message);
} finally {
  try {
    if (fs.existsSync(tempUserDataDir)) {
      fs.rmSync(tempUserDataDir, { recursive: true, force: true });
    }
  } catch (e) {}
}
