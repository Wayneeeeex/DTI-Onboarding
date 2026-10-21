# DTI Region 11 Onboarding System — User Manual

**Department of Trade and Industry, Regional Office XI**
Mintrade Bldg., Monteverde-Sales Sts., Davao City

---

## About This Manual

This manual covers the DTI Region 11 Onboarding System, a web application that guides newly
hired employees through onboarding, records their progress, and gives supervisors and
administrators the tools to coach and manage that journey.

The manual is organised by **account type**, because what you can do depends entirely on your
role. Read the section that matches your account:

| Your role | Read this section |
|---|---|
| New employee | [Part 4 — Employee Guide](#part-4--employee-guide) |
| Supervisor / line manager | [Part 5 — Supervisor Guide](#part-5--supervisor-guide) |
| Administrator / HR officer | [Part 6 — Administrator Guide](#part-6--administrator-guide) |
| System developer / IT | [Part 7 — Developer Guide](#part-7--developer-guide) |

Everything that is identical for everybody — signing in, the layout of the screen, your profile,
your settings, the AI assistant — is covered **once** in [Part 3](#part-3--your-workspace) and is
not repeated in the role sections.

### Screenshot placeholders

Every screenshot in this manual is marked with a **Figure** label and a reserved gap. When
capturing screenshots, insert the image directly beneath its label so the sequence stays intact.
Captions are already numbered and in reading order — please do not renumber them.

---

## Table of Contents

- [Part 1 — Introduction](#part-1--introduction)
  - [1.1 What the system does](#11-what-the-system-does)
  - [1.2 The four account types](#12-the-four-account-types)
  - [1.3 The onboarding journey at a glance](#13-the-onboarding-journey-at-a-glance)
- [Part 2 — Signing In and Out](#part-2--signing-in-and-out)
  - [2.1 Signing in](#21-signing-in)
  - [2.2 Two-Factor Authentication](#22-two-factor-authentication)
  - [2.3 If you forget your password](#23-if-you-forget-your-password)
  - [2.4 Changing your password](#24-changing-your-password)
  - [2.5 Signing out](#25-signing-out)
- [Part 3 — Your Workspace](#part-3--your-workspace)
  - [3.1 The screen layout](#31-the-screen-layout)
  - [3.2 Light and dark mode](#32-light-and-dark-mode)
  - [3.3 Notifications](#33-notifications)
  - [3.4 My Profile](#34-my-profile)
  - [3.5 Settings](#35-settings)
  - [3.6 The HeRO AI assistant](#36-the-hero-ai-assistant)
  - [3.7 Email the system sends you](#37-email-the-system-sends-you)
- [Part 4 — Employee Guide](#part-4--employee-guide)
- [Part 5 — Supervisor Guide](#part-5--supervisor-guide)
- [Part 6 — Administrator Guide](#part-6--administrator-guide)
- [Part 7 — Developer Guide](#part-7--developer-guide)
- [Part 8 — Shared Reference](#part-8--shared-reference)
  - [8.1 Glossary](#81-glossary)
  - [8.2 Who can do what](#82-who-can-do-what)
  - [8.3 The standard coaching session types](#83-the-standard-coaching-session-types)

---

# Part 1 — Introduction

## 1.1 What the system does

The Onboarding System replaces a paper-based onboarding tracker. It gives every new employee a
single place to:

- work through assigned **onboarding modules** (reading, watching, and testing),
- **upload required documents** for an administrator to review,
- attend **coaching sessions** with a supervisor,
- record **reflections** in a journal, and
- see, at any moment, exactly how far along they are.

At the same time it gives supervisors and administrators a live view of the same information, so
nobody has to ask "where is this person at?" — the answer is on the screen.

## 1.2 The four account types

| Account type | Who it is for | What they are responsible for |
|---|---|---|
| **Employee** | Newly hired personnel completing onboarding | Completing modules, documents, coaching sessions and reflections |
| **Supervisor** | Line managers and mentors | Coaching one assigned employee, tracking their progress, scheduling sessions |
| **Administrator** | HR and administrative staff | Creating accounts, building the journey, approving documents, configuring the system |
| **Developer** | IT staff maintaining the system | Everything an administrator can do, plus full technical access |

Your account type is decided by an administrator when your account is created, and it determines
which menu items you see. If something you need is missing from your menu, ask an administrator to
check your account type.

> **Note for the curious:** in the live system the *Developer* account type is disabled when the
> application is running in production, so a developer cannot normally sign in to the deployed
> portal. It exists for local development and troubleshooting.

## 1.3 The onboarding journey at a glance

An employee's onboarding is organised as a sequence of **phases**. Each phase has its own set of
things to be done. The employee must finish everything in a phase before the system moves them to
the next one automatically.

The standard journey is:

| # | Phase | What happens here |
|---|---|---|
| 1 | **Preparation** | Pre-employment requirements and documentation |
| 2 | **Introduction** | General orientation and workplace integration |
| 3 | **First Month** | Target setting and initial performance review |
| 4 | **Discovery** | 3rd–6th month coaching and reflective practice |
| 5 | **Engagement** | 1st year milestone coaching and integration |
| 6 | **Completed** | Onboarding successfully completed |

Administrators can rename phases, reorder them, add new ones, or remove ones that are no longer
relevant. See [6.5 Phases & Criteria](#65-phases--criteria).

Three things can satisfy a phase:

1. **Modules** — assigned reading, video, or a quiz.
2. **Document requirements** — files the employee uploads, which an administrator approves.
3. **Evaluation criteria** — the rules that decide whether the phase is finished, such as
   "3 coaching sessions completed" or "2 journal entries written".

The system re-checks all of this automatically, so a person moves forward the moment their last
remaining item is done. They never have to ask to be "promoted" to the next phase.

---

# Part 2 — Signing In and Out

## 2.1 Signing in

1. Open the portal in your browser. You will land on the sign-in page.
2. Enter your **Government Email** — this is the same email address the HR Unit used to create
   your account.
3. Enter your **Password**.
4. Click **Sign In to Onboarding Portal**.

If you are signing in on a phone or tablet, the layout adapts automatically and the menu becomes a
slide-out panel.

**Figure 1. Sign-In Page**

> *(reserved gap for screenshot)*

## 2.2 Two-Factor Authentication

For your security, the system uses a **two-step sign-in** by default. After you enter your email
and password, the system sends a **6-digit security code** to your registered email address and
asks you to type it in.

1. Enter your email and password as usual.
2. The page moves to a **Two-Factor Security** step showing a masked version of your email.
3. Open your email inbox and find the message *"Your DTI 11 Login Verification Code: ######"*.
4. Type the 6 digits into the code box and click **Verify & Sign In**.

Things worth knowing about the code:

- It is valid for **10 minutes**.
- It can be used **only once**.
- If you do not receive it, or it has expired, click **Resend Code**. There is a 60-second
  wait before you can request a new one.
- Requesting a new code **invalidates** any previous code.

**Figure 2. Two-Factor Verification**

> *(reserved gap for screenshot)*

> **If this is inconvenient:** two-factor authentication can be switched off. See
> [3.5 Settings](#35-settings). Turning it off is your choice, but we recommend leaving it on.

## 2.3 If you forget your password

The system has **no self-service password reset**. This is deliberate — it prevents anyone who
knows your email address from taking over your account.

To recover access:

1. Click **Forgot password?** on the sign-in page.
2. Read the instructions shown.
3. Log in to your **HRIS account** and use the "Request Form" to submit a reset request.
4. If you cannot access HRIS, contact the HR Team by email, Viber, or Messenger.

The HR Unit will issue you a new password.

**Figure 3. Password Recovery Notice**

> *(reserved gap for screenshot)*

## 2.4 Changing your password

When an administrator creates your account, they set a **temporary password** and the system will
ask you to change it. To change it at any other time, use the change-password control that appears
when you are prompted. You must know your current password, and the new password you choose will
replace the old one immediately.

## 2.5 Signing out

Click the **avatar** in the top-right corner of the screen, then choose **Sign Out** from the menu
that appears.

Always sign out when you are finished, especially on a shared or public computer. Your session
ends automatically after about 15 minutes of inactivity on a short-lived token, and a longer
refresh window keeps you signed in for up to 7 days.

---

# Part 3 — Your Workspace

Everything in this part works the same way for every account type.

## 3.1 The screen layout

Once signed in, the screen has three fixed areas:

- **Left sidebar** — your menu. The items you see depend on your account type. The active item is
  highlighted, and employees additionally see an **Overall Progress** card at the bottom showing
  their percentage and a progress bar.
- **Top bar** — the organisation name on the left, then the name of the page you are on. On the
  right are the light/dark toggle, the notification bell, and your avatar.
- **Main area** — the page itself.

**Figure 4. Main Interface Layout**

> *(reserved gap for screenshot)*

**Figure 5. Employee Sidebar with Overall Progress**

> *(reserved gap for screenshot)*

**The menus by account type:**

| Account type | Menu items |
|---|---|
| Employee | Dashboard · Modules · My Checklist · Meetings · Calendar · My Profile · Settings |
| Supervisor | Dashboard · Supervisee Progress · Meetings & Coaching · My Profile · Settings |
| Administrator | Dashboard · Employee Tracking · Meetings & Coaching · Users & Assignments · Module Creation · Phases & Criteria · My Profile · Settings |
| Developer | Same as Administrator, plus My Checklist |

The system remembers the last page you visited, so returning to the portal brings you back to where
you left off.

## 3.2 Light and dark mode

Click the **sun or moon icon** in the top bar to switch between light and dark appearance. The
whole application changes immediately — headings, cards, tables, and buttons all re-colour.

> **Please note:** this preference is stored **in your browser on this device only**. It is not
> tied to your account, so it will not follow you to a different computer, and it will reset if you
> clear your browser data. On a first visit the system follows your device's own light/dark
> setting.

**Figure 6. Dark Mode**

> *(reserved gap for screenshot)*

## 3.3 Notifications

Click the **bell icon** in the top bar to see recent activity. A red dot on the icon means there is
something new. The panel lists the most recent items; anything requiring immediate attention is
sorted to the top.

What generates a notification depends on your role:

| Account type | Notifications you receive |
|---|---|
| Employee | Upcoming meetings, modules needing your action, approved document submissions, completed phases, and any personal calendar reminders that have come due |
| Supervisor | Your employee's document uploads (flagged urgent while awaiting review), quiz results with score and pass/fail, and completed modules — for your own employee only |
| Administrator / Developer | The same events, but for **all** employees in the office |

> **Please note:** notifications are generated from live system data each time you open the panel.
> They are not stored, and items do not stay "unread" once you have seen them.

**Figure 7. Notification Panel**

> *(reserved gap for screenshot)*

## 3.4 My Profile

Open **My Profile** from the sidebar. The page has three parts.

**Identity banner.** Your initials, your name, your role, and your Employee ID. If your account is
enrolled in the onboarding journey, an **onboarding progress ring** shows your percentage and
"X of Y steps".

**Employment Details.** Your employment record, maintained by your administrator. Fields with no
value are simply not shown — you will never see an empty row or a placeholder dash. Depending on
your account, these may include:

- Role
- Employee ID
- Government Email
- Division
- Office Location — *always* DTI Regional Office XI, Mintrade Bldg., Monteverde-Sales Sts., Davao City
- Official Start Date
- Line Manager
- Peer Partner

**Editing your name.** Click **Edit Name**, type your new name, then **Save** or **Cancel**. A name
cannot be left blank.

> **Fields you cannot change yourself:** Division, Employee ID, and Official Start Date are
> maintained by an administrator. If any of them are wrong or missing, ask an administrator to
> correct them in **Users & Assignments**. Office Location is fixed because the office operates a
> single site.

**Account & Security.** A read-only summary of your two-factor authentication, your email
notification preference, and your timezone. These are displayed here for convenience — you change
them in [Settings](#35-settings).

**Figure 8. My Profile**

> *(reserved gap for screenshot)*

## 3.5 Settings

Open **Settings** from the sidebar. There are two options, and both save **automatically** — there
is no Save button. After you flip a toggle, the header briefly shows "Saving changes…" and then a
green "Saved".

| Setting | What it does |
|---|---|
| **Email Notifications** | Controls whether you are emailed about **scheduled and rescheduled coaching sessions**. |
| **Two-Factor Authentication** | Whether you must enter a 6-digit code at sign-in. On by default. |

> **Important:** the Email Notifications setting governs **meeting** emails only. Some emails —
> your welcome email, your login security code, document approval decisions, and your certificate
> of completion — are always sent, because they are required by policy or by security. Turning this
> setting off will not silence those.

**Figure 9. Settings**

> *(reserved gap for screenshot)*

## 3.6 The HeRO AI assistant

Every account has access to **HeRO AI**, the office's policy assistant. It answers questions about
civil service rules, leave and benefits, and onboarding requirements, drawing only on official
policy documents.

**To open it,** either click the floating blue chat button in the bottom-right corner of any page,
or click **Chat with HeRO AI** on the employee dashboard.

You will see a greeting, plus a few suggested topics you can click to try. Type your question in
the box and press Enter, or click the send button. While HeRO is searching you will see
*"Consulting policy documents…"*.

Answers include:

- **Source chips** beneath the text, naming the policy documents the answer came from.
- **Follow-up question buttons** you can click to continue the conversation.
- **A reset button (↻)** in the header to start a fresh conversation.

**When HeRO cannot answer from the policy documents**, a red panel appears offering to email HR
directly. This is intentional — for anything requiring official approval or a policy ruling that
is not in the documents, the answer is to go to a human. The same panel appears if the AI service
is temporarily unavailable.

**Figure 10. HeRO AI Assistant**

> *(reserved gap for screenshot)*

## 3.7 Email the system sends you

| Email | When it arrives |
|---|---|
| **Onboarding Account Details** | When an administrator creates your account. Contains your username and temporary password. |
| **Login Verification Code** | Each time you sign in with two-factor authentication enabled. |
| **Scheduled Meeting** | When a supervisor schedules a coaching session for you. |
| **Rescheduled Meeting** | When a supervisor postpones a session. |
| **Submission Status** | When an administrator approves or asks you to revise a document. |
| **Certificate of Completion** | When you reach 100% and finish the final phase. Includes a feedback survey link. |
| **Onboarding Reminder** | Automatically, if you have been inactive for 1, 3, 6, or 12 months. |

If you are not receiving meeting emails, check **Email Notifications** in
[Settings](#35-settings) first.

---

# Part 4 — Employee Guide

This section covers what is specific to a new employee. Signing in, the layout, your profile,
settings and HeRO AI are covered in [Parts 2 and 3](#part-2--signing-in-and-out).

## 4.1 Your dashboard

Your dashboard is your starting point each day. It answers one question: **what should I do next?**

**Header.** It shows today's date, a greeting, and your **Official Start Date** (or "Not yet set"
if an administrator has not recorded it yet). If you have items that need attention, a line
reads *"You have N urgent action(s) requiring your attention."*

**Your four key numbers.** Each is clickable and takes you to the relevant page.

| Card | What it shows | Click goes to |
|---|---|---|
| **Tasks Complete** | How many of your modules you have finished | Modules |
| **Urgent Actions** | Modules needing work, plus any missed or postponed meetings | Modules, filtered to urgent items |
| **Completion Rate** | Your overall onboarding percentage | My Checklist |
| **Steps Complete** | Completed steps out of the total | My Checklist |

**Orientation & Welcome Videos.** Three welcome videos from the Regional Director, a tour of the
office, and the history and mandate of DTI. Until an administrator uploads a video, that tab shows
a "Pending" marker.

**HRIS Portal.** A shortcut to the official HRIS system for your employee profile, attendance, and
benefits. If the link has not been configured, the button is disabled.

**Upcoming Meetings.** Your next three scheduled sessions, with the type, organiser, date and time.

**Onboarding Modules.** A grid of every module assigned to you. Each card shows its status and the
action you need to take.

**Figure 11. Employee Dashboard**

> *(reserved gap for screenshot)*

**Module statuses you will see on a card:**

| Status | Meaning | What the button says |
|---|---|---|
| **Not Started** | Assigned, not opened | "Continue" |
| **In Progress** | You have started it | "Continue" |
| **Action Required** | Needs your attention, e.g. a document was sent back | "Take Action" |
| **Completed** | Finished | "Done ✓" |
| **Locked** | Not yet released to you | "🔒 Locked" |

**Figure 12. Module Grid with Status Badges**

> *(reserved gap for screenshot)*

**Urgent action banner.** When something needs your attention, a banner appears at the bottom
telling you what it is. If you have a missed or postponed meeting, it names the session and asks you
to speak to your supervisor about rescheduling.

> **Please note:** the two buttons on this banner (*Take Action* and *Remind me later*) are visual
> prompts. To act on the item, use the module card or the **Urgent Actions** card above — those
> take you to the right place.

**Figure 13. Urgent Action Banner**

> *(reserved gap for screenshot)*

## 4.2 Modules

Modules are the assigned learning content: things to read, watch, or be tested on. Open **Modules**
from the sidebar.

Click any card to open the module. The page has a series of **steps** — an overview followed by one
step per lesson. Use the pills at the top to jump between them, or the **Previous Step** and
**Next Lesson** buttons at the bottom.

**Figure 14. Module Lessons and Step Navigation**

> *(reserved gap for screenshot)*

**The Overview step** shows what the module covers, any attached orientation document you can
download, and a roadmap of all lessons. Lessons you have not yet reached show a padlock and cannot
be opened — work through them in order.

**Each lesson step** shows its notes and any attached resource file, which you can download.

**Marking a module complete.** On the final step, click **Finish & Complete Module**. For video
modules you must watch at least 90% of the video first, or the button stays greyed out and reads
*"Watch Video to Unlock"*. You will see a confirmation when the module is recorded as complete.

> **Note:** the furthest lesson you have reached is remembered **in your browser on that device
> only**. If you move to a different computer or clear your browser data, you start again from the
> first lesson. Your overall module completion is recorded on the server and is never lost, so a
> finished module stays finished.

**Locked modules.** If a module is scheduled for a later date it appears greyed out with a
padlock and the date it will open. You cannot open it early, and the system will refuse to record
progress against it. Locked modules are also not counted against your completion percentage, so
they will not hold your score down while you wait.

**Figure 15. Locked Module**

> *(reserved gap for screenshot)*

**Downloading attachments.** Modules and individual lessons can include a document or media file.
These appear with a file name, its size, and a **Download File** button.

### 4.2.1 Quizzes

Some modules are assessments rather than reading. You reach them from the module overview
(**Start Quiz Assessment**), from your checklist (**Take Quiz**), or from a module card.

**Figure 16. Quiz Assessment**

> *(reserved gap for screenshot)*

How it works:

1. Answer every question. Multiple-choice questions present buttons; written-answer questions
   present a text box.
2. Click **Submit Quiz**. If you have left anything blank you will be told and can continue.
3. Your answers are graded immediately and you see the result straight away.

**The passing grade is 70%.** Every attempt is recorded, whether you pass or fail.

**Figure 17. Quiz Result**

> *(reserved gap for screenshot)*

| Result | What happens |
|---|---|
| **Congratulations! You Passed** | The module is marked complete and any related checklist item is approved for you automatically. |
| **Not Passed Yet — Try Again** | Nothing changes. Click **Review & Retake Quiz** to try again. You may retake as many times as you need. |

## 4.3 My Checklist

The checklist is the core of your onboarding. It shows, phase by phase, everything you must
complete and how far through it you are.

At the top you see your **current phase** and your **overall progress**. If you have been given a
**Buddy / Peer Partner**, their name is shown too.

Each phase expands to show two kinds of content.

### 4.3.1 Required Documents & Signatures

These are the files you must provide. For each one, upload the requested document.

| Status | Meaning | What you can do |
|---|---|---|
| **Not Submitted** | You have not uploaded anything | Upload File |
| **PENDING** | Uploaded, waiting for an administrator | Replace File |
| **APPROVED** | Accepted | Nothing — the item is closed |
| **REJECTED NEEDS REVISION** | An administrator asked for changes | Re-upload File after reading their feedback |

**Figure 18. My Checklist — Document Requirements**

> *(reserved gap for screenshot)*

**Uploading a document:**

1. Find the requirement in your current phase.
2. Click **Upload File** and choose the file from your computer.
3. Wait for the upload to finish. The maximum file size is **30 MB**.
4. The item moves to **PENDING** automatically — you do not need to submit it separately.

> **Please note:** a rejected document shows the administrator's comment in red above the upload
> button. Read it before re-uploading, or the same request will be sent back again.

**Figure 19. Document Feedback and Re-upload**

> *(reserved gap for screenshot)*

Some items are not uploads at all. Where a requirement is satisfied by finishing a module, you will
see **Open Module** or **Take Quiz** instead, and the system records it for you when you pass or
complete it.

### 4.3.2 Required Milestones & Evaluation Criteria

These are the rules that decide whether your phase is finished. Each one shows either a green tick
and **Completed** with the date, or a grey clock and **Awaiting completion**.

Depending on your phase, a criterion might ask you to:

- have a document approved,
- complete a particular module or pass its quiz,
- attend a particular coaching session,
- reach a milestone your supervisor records,
- or write a set number of journal entries.

Where you can do something about it yourself, a button is shown — **Take Quiz**, **Watch now**, or
**Open now**.

**Figure 20. Evaluation Criteria**

> *(reserved gap for screenshot)*

> **If a criterion shows a red warning that it is misconfigured**, it points at content that no
> longer exists. This is not something you can fix — report it to your administrator, who can
> correct the phase criteria.

**How you move to the next phase.** There is nothing to submit and nothing to request. The moment
every criterion in your current phase is met, the system moves you forward automatically. When you
clear the final phase, you receive your **Certificate of Completion** by email along with a
feedback survey link.

### 4.3.3 Journals, training requests, and your meetings

Three tools sit at the bottom of the checklist page.

**Journals & Reflective Log.** Write a reflection on your current phase and click **Submit
Reflection**. Each entry is tagged with the phase and date it belongs to. You can read past entries
here and they also appear on your calendar, but entries cannot be edited or deleted once
submitted.

**Figure 21. Journals and Reflective Log**

> *(reserved gap for screenshot)*

**Request Professional Training.** If you need a training course that is not part of your
standard journey, type what you need and click **Request**. The request is logged for an
administrator, who approves or declines it, and marks it attended when you have done it.

**Figure 22. Professional Training Requests**

> *(reserved gap for screenshot)*

**Coaching & Onboarding Meetings.** A summary of your sessions with their organiser, type, date
and whether they are completed or still scheduled.

## 4.4 Meetings

Open **Meetings** from the sidebar to see your full meeting history — orientations, target setting,
and recurring coaching sessions, newest first.

Each meeting shows its type, date and time, who organised it, and its status:

| Status | Meaning |
|---|---|
| **Completed** | The session took place and was recorded |
| **Missed** | It was held or elapsed and was not completed |
| **Postponed** | It was rescheduled to a new date |
| **Upcoming** | Still to happen |

**What you can do:** write your own notes on any meeting. Use the
**Meeting Reflections & Notes** box to record takeaways, targets agreed, questions raised, or
feedback received, then click **Save Notes**.

**Figure 23. Meetings and Onboarding Log**

> *(reserved gap for screenshot)*

**Figure 24. Writing Meeting Notes**

> *(reserved gap for screenshot)*

> **Please note:** you cannot reschedule, cancel, or change the status of a meeting. Only your
> supervisor or an administrator can do that. If you need a session moved, ask them. A missed or
> postponed meeting stays in your denominator and will hold your completion percentage down until
> it is completed.

## 4.5 Calendar

The calendar brings your meetings, journal entries, personal notes, and any module with a due date
into one month view. Use the arrows to move between months; today is outlined.

Click any item to see its full details. Click a day to open it and add a note.

**Personal notes and reminders.** From a day, you can add a note with a title, optional detail, and
mark it as **Important** (star) or give it a **Reminder** time. Personal notes are private to you and
can be deleted.

**Figure 25. Calendar Month View**

> *(reserved gap for screenshot)*

**Figure 26. Adding a Personal Note or Reminder**

> *(reserved gap for screenshot)*

> **Please note:** modules appear on the calendar once an administrator gives them a due date. At
> present the module setup does not carry due dates, so in practice you will see your meetings,
> journal entries and personal notes here.

---

# Part 5 — Supervisor Guide

This section covers what is specific to supervising an employee. Signing in, the layout, your
profile, settings and HeRO AI are covered in [Parts 2 and 3](#part-2--signing-in-and-out).

## 5.1 Who you can see

A supervisor is assigned to employees by an administrator. The system does **not** assign
employees automatically — if nobody has been linked to you, you will see an empty list and should
ask an administrator to link you to your employee.

- You see **only** the employees linked to you. Opening anyone else's record is refused.
- The intended arrangement is **one employee per supervisor**. If you have been given more than
  one, your dashboard still focuses on the first, but you can reach the others from the tracker
  list.

## 5.2 Supervisor dashboard

**Figure 27. Supervisor Dashboard**

> *(reserved gap for screenshot)*

**Quick Management Tools** — two cards that jump you to the Employee Progress Tracker and to
Meetings & Coaching.

**Your employee's three key numbers.** These are scoped to your one assigned employee, and they are
calculated by the same formula the employee sees, so the two always agree.

| Card | What it shows |
|---|---|
| **Assigned Supervisee** | Who you are coaching, their position and current phase |
| **Onboarding Progress** | Their percentage and "X of Y steps completed" |
| **Coaching Sessions** | Sessions completed, with scheduled and missed counts |

If any session has been missed, the Coaching Sessions card turns red and includes a "missed" count —
this is your signal to follow up.

**Figure 28. Assigned Employee KPIs**

> *(reserved gap for screenshot)*

**Coaching & Mentoring Guides.** A library of short videos on effective leadership, coaching
techniques, and mentoring. Click any card to watch it in the player. You can browse the library and
watch every guide, but **adding and removing guides is reserved for administrators**.

**Figure 29. Coaching Guides Carousel**

> *(reserved gap for screenshot)*

> **Important:** you **cannot approve or reject documents**. You can see them, open them, and track
> their status, but the decision is always made by an administrator. If something is waiting, you
> will see it labelled *"Awaiting admin approval."*

## 5.3 Supervisee Progress

The tracker lists your employee with their division, current phase, and overall progress, along
with their start date.

**Filters.** Narrow the list by **Division**, **Month**, and **Year**. The month and year filters
are based on the employee's start date. Use **Clear** to reset, and the counter on the right shows
how many of your employees are currently listed.

> **Note:** an employee with no recorded start date will not appear when you filter by month or
> year. Leave those filters empty to include them.

**Figure 30. Employee Progress Tracker with Filters**

> *(reserved gap for screenshot)*

**Figure 31. Filtered Results**

> *(reserved gap for screenshot)*

**The detail panel.** Click an employee card to open their full record. It shows their current
phase, then every phase in order with:

- **Document requirements** — title and status, with a button to open the uploaded file where one
  exists. Pending items are labelled *"Awaiting admin approval."* Reviewer comments are shown when
  an administrator has made one.
- **Evaluation criteria** — each rule with a tick or an empty circle, labelled in plain language,
  and showing the date it was met. Met criteria are marked with a completion date so you can see
  exactly when progress happened.
- **Quiz results** — any quizzes your employee has taken, with the score, whether they passed, and
  a **Review Answers** button.

**Figure 32. Supervisee Detail Panel**

> *(reserved gap for screenshot)*

**Reviewing a quiz.** Click **Review Answers** to open the submission. Every question is shown with
a tick or a cross. For multiple choice, the correct answer is labelled *(Correct Key)* and your
employee's incorrect selection is labelled *(Employee Selected)*. For written questions, their
answer is shown beside the answer key.

This is **read-only** — you can see how they answered, but you cannot change the score or the
result.

**Figure 33. Reviewing Quiz Answers**

> *(reserved gap for screenshot)*

## 5.4 Meetings & Coaching

**Figure 34. Meetings and Coaching**

> *(reserved gap for screenshot)*

The page lists every session involving your employee — those you organised and those scheduled for
them — with the type, date, status, and the actions available to you.

**Scheduling a session:**

1. Click **Schedule Meeting**. If you have no assigned employee, this button will not appear.
2. Choose the **employee**.
3. Choose the **session type**. See the full list in
   [8.3 The standard coaching session types](#83-the-standard-coaching-session-types).
4. Set the **date and time**.
5. Click **Schedule**. Your employee is emailed, provided they have email notifications switched on.

**Managing an existing session.** The available action depends on its status.

| Status | What you can do |
|---|---|
| **Scheduled** / **Postponed** | Complete · Missed · Postpone |
| **Missed** | Postpone only |
| **Completed** | Nothing — it is a permanent record |

**Marking complete** immediately updates your employee's progress and re-evaluates their phase
criteria, so this is the action that actually advances them.

**Figure 35. Completing a Coaching Session**

> *(reserved gap for screenshot)*

**Postponing** asks for a new date and time, and emails your employee.

**Figure 36. Postponing a Session**

> *(reserved gap for screenshot)*

> **Please note:** a session can only be managed by the person who organised it, that employee's
> supervisor, or an administrator. A missed or postponed session continues to count against your
> employee's completion percentage until it is completed, so it is worth rescheduling promptly.

## 5.5 Adding a session type

If the standard types do not cover a session you need, you can add your own.

Either click **+ Add Custom Meeting Type…** in the type dropdown while scheduling, or open
**Configure Meeting Types** to manage the full list.

**Figure 37. Adding a Custom Session Type**

> *(reserved gap for screenshot)*

**Configure Meeting Types** shows every type in use. You can add new ones and delete the custom ones
you no longer need. The eight standard types cannot be deleted.

**Figure 38. Session Type Settings**

> *(reserved gap for screenshot)*

> **Two things to be aware of.** First, a custom type you add is immediately visible to **all**
> supervisors and administrators, not just you. Second, types cannot be renamed once created — only
> added and deleted. Deleting a custom type removes it from future scheduling but does not affect
> sessions already recorded under it.

## 5.6 What you cannot do as a supervisor

For clarity, the following are reserved for administrators:

- Approving or rejecting document submissions
- Recording a milestone as done
- Creating, editing, or deleting user accounts
- Assigning employees to supervisors or peer partners
- Building modules, phases, and evaluation criteria
- Adding or removing coaching guide videos
- Changing system configuration

---

# Part 6 — Administrator Guide

This section covers what is specific to administering the system. Signing in, the layout, your
profile, settings and HeRO AI are covered in [Parts 2 and 3](#part-2--signing-in-and-out).

## 6.1 Admin dashboard

**Figure 39. Admin Dashboard**

> *(reserved gap for screenshot)*

**Five key numbers**, each clickable:

| Card | Click takes you to |
|---|---|
| **Total Employees** | Users & Assignments |
| **Total Supervisors** | Users & Assignments |
| **Onboarding Modules** | Phases & Criteria |
| **Avg. Completion** | Employee Tracking — the office-wide average |
| **Pending Trainings** | Opens the training approval queue |

**Admin Tools** — four cards linking to Users & Assignments, Employee Tracking, Phases & Criteria,
and System Configuration.

**Training Request Approvals.** Clicking **Pending Trainings** opens the queue of training requests
your employees have submitted. For each one you can **Approve** it, **Reject** it, or — once
approved — **Mark Attended** when the employee has completed the course.

**Figure 40. Training Request Approvals**

> *(reserved gap for screenshot)*

## 6.2 Users & Assignments

**Figure 41. Users and Assignments**

> *(reserved gap for screenshot)*

The left panel creates accounts; the right lists everybody in the system.

### 6.2.1 Creating an account

1. **Full Name** — as it should appear on the employee's ID.
2. **Government Email** — their work email, which will also be their username.
3. **Employee ID** — must be unique across the system.
4. **Division** — **required for employees.** This is an HR fact and the employee cannot change
   it themselves. It may be left blank for supervisors and administrators.
5. **Official Start Date** — the date onboarding genuinely begins. This anchors milestone
   reminders and is shown on the employee's profile.
6. **Temporary Password** — the employee must change this at first sign-in.
7. **Role** — Employee, Supervisor, or Administrator.
8. Click **Create User**.

The system automatically enrols a new employee in the first phase of the journey, creates their
settings, and emails them their username and temporary password.

**Figure 42. Create User Form**

> *(reserved gap for screenshot)*

**Rules you will hit:**

- A duplicate Employee ID is rejected.
- Creating an employee **without a division** is rejected — this is required so the employee's
  profile is complete on day one.
- Email delivery can fail silently in development environments; if an employee reports not receiving
  their welcome email, give them the credentials directly.

### 6.2.2 Editing an account

Click the pencil icon on any user to open the edit panel. It contains the same fields, plus an
optional new password.

**Figure 43. Edit User**

> *(reserved gap for screenshot)*

- A division **cannot be removed** from an employee, and you cannot change someone's role to
  Employee without one. This prevents creating an employee with an incomplete record.
- Setting a new password here re-requires the user to change it at next sign-in.
- Editing an account does **not** change their supervisor or peer partner.

### 6.2.3 Assigning a line manager or peer partner

Click the link icon on an employee's row.

**Figure 44. Assigning a Line Manager or Peer Partner**

> *(reserved gap for screenshot)*

1. Choose **Supervisor** or **Peer Partner**.
2. Pick a person from the dropdown.
3. Click **Save**.

- Supervisor options are everyone with a Supervisor or Administrator role.
- Peer partner options are every other user in the system.
- Assignment is **replace-only** — saving a different person moves the assignment, and there is no
  "unassign" control. To remove an assignment, contact a developer.

> **Important:** this is the step that gives a supervisor access to an employee. Until it is done,
> the supervisor sees an empty tracker. There is no automatic assignment, by design.

### 6.2.4 Deleting an account

Click the trash icon. You cannot delete your own account. Deletion is permanent and removes the
person's onboarding records, submissions, meetings, journals, quiz attempts, and module progress
along with the account itself.

## 6.3 Module Creation

Modules are the learning content employees work through. **Employees only see a module once it is
linked to a phase** — see [6.3.3](#633-linking-a-module-to-a-phase).

**Figure 45. Module Creation**

> *(reserved gap for screenshot)*

### 6.3.1 Creating a module

Fill in the single row: **Title** (required), **Description**, **Type**, and **Order**.

| Type | Use it for | How the employee completes it |
|---|---|---|
| **Video** | Recorded briefings | Watches the video |
| **Document** | Handbooks, policy PDFs | Reads and marks complete |
| **Quiz** | Knowledge checks | Passes the assessment (70%) |
| **File Upload** | Submission-style modules | Uploads a file |
| **Text Content** | Written guidance | Reads and marks complete |
| **External Link** | Material hosted elsewhere | Opens the link |

Optionally attach an **orientation document** (up to 25 MB) and add **lessons** — an outline of
individual topics, each with its own notes and optional attachment.

**Figure 46. Module Lessons**

> *(reserved gap for screenshot)*

Empty lessons are discarded when you save. Click **Add Module** to create it, or the pencil on a
module row to load it back into the same form for editing.

### 6.3.2 Archiving and restoring

Archiving hides a module from employees without deleting anything. Archived modules move into the
**Archived Modules** panel where you can restore them or delete them permanently.

> **Please note:** permanently deleting a module also removes employee progress and submissions
> recorded against it. This cannot be undone.

### 6.3.3 Linking a module to a phase

On each module card, use the **Link to phase** dropdown.

**Figure 47. Linking a Module to a Phase**

> *(reserved gap for screenshot)*

This creates a checklist item of type *Module Completion* under that phase, which is what makes the
module visible to employees in their checklist. Unlinking removes it again.

> **One file per requirement:** each linked item is a single checklist slot. If employees need to
> submit more than one file for a module, create a second requirement.

## 6.4 Quiz builder

Modules of type **Quiz** have a **Setup Quiz** button.

**Figure 48. Quiz Builder**

> *(reserved gap for screenshot)*

1. Click **+ Add Question Card**.
2. Enter the question text.
3. Choose the type:
   - **Multiple Choice** — add your options and click the radio beside the correct one. You must
     have at least two options; you cannot go below two.
   - **Short Text Answer** — enter the correct answer. Employee input is compared
     case-insensitively, ignoring surrounding spaces.
4. Repeat for as many questions as you need, then click **Save Quiz Details**.

**The passing grade is fixed at 70%** and cannot be configured per quiz.

When an employee passes, the module is marked complete and the related checklist item is approved
automatically — no manual approval is needed. A failed attempt is recorded but changes nothing.

## 6.5 Phases & Criteria

This is where you design what employees must do and how the system decides they are finished.

**Figure 49. Phases and Criteria**

> *(reserved gap for screenshot)*

### 6.5.1 Managing phases

Create a phase with a **Name**, an **Order** number, and a **Description**. Order is the only thing
that determines sequence — there is no drag-and-drop, so set it numerically.

Edit, archive, or restore phases from the same screen. Archived phases are hidden from employees
but recoverable.

> **Please note:** permanently deleting a phase removes its criteria and requirements, deletes
> employee submissions against them, and unassigns any employee who was on that phase. Employees
> affected this way will need to be re-placed. Archive instead of deleting.

### 6.5.2 Document requirements

Expand a phase to add the files employees must upload. Give each a **title** and a **type** —
document upload, form submission, module completion, meeting attendance, or external form.

**Figure 50. Phase Document Requirements**

> *(reserved gap for screenshot)*

The instruction on this screen is important: **create the requirement first, then add a criterion
that points at it.** A requirement on its own does not gate the phase.

### 6.5.3 Evaluation criteria

Criteria are the rules. All criteria in a phase must be satisfied before the employee advances.

| Criterion | What it requires | Set it by |
|---|---|---|
| **Approve Document** | An administrator approves a specific requirement | Choosing the requirement |
| **Complete Module** | The employee finishes a specific module | Choosing the module |
| **Coaching Session** | A completed session of a given type | Choosing the session type |
| **Milestone** | You record a named milestone as done | Typing a milestone name |
| **Journal Entries** | The employee writes at least N reflections | Setting a minimum number |

**Figure 51. Adding an Evaluation Criterion**

> *(reserved gap for screenshot)*

Notes that will save you time:

- **Milestones are recorded by you**, not the employee. An administrator or supervisor-side
  "Mark done" button on the tracker is the only way a milestone criterion is ever satisfied. Use
  them for things that happen outside the system, such as a probationary review.
- **Journal counts are all-time**, not per phase. Writing three entries in phase 2 also counts
  toward a phase 4 target.
- **Session matching is forgiving.** "General Orientation", "New Employee Orientation", and
  `ORIENTATION` are all treated as the same session, so renaming a criterion will not strand an
  employee.
- The system stops an employee at a phase with **no criteria** treated as already complete. A phase
  with no criteria therefore offers no gate at all.
- Criteria are checked continuously, so removing an employee's last unmet item moves them forward
  immediately.

## 6.6 Employee Tracking and document approval

Employee Tracking is the same screen supervisors use, but with the approval controls enabled. It
lists **every** employee in the office, with the same division, month, and year filters.

**Figure 52. Employee Tracking**

> *(reserved gap for screenshot)*

Click an employee to open the detail panel, then find the document you want to review.

**Figure 53. Reviewing a Document**

> *(reserved gap for screenshot)*

1. Click **Check & Review PDF**.
2. Open the file with **View File** and check it.
3. Choose **Approve PDF** or **Request Revision**.
4. Type a **comment** if you are requesting changes — this is shown to the employee, so make it
   specific and actionable.
5. Click **Save**.

**What the employee sees next:**

| Your decision | Employee sees |
|---|---|
| **Approve** | Status turns green, the item closes, and they are emailed |
| **Request Revision** | Status turns red, your comment appears in red, and the upload button becomes **Re-upload File** |

**Figure 54. Requesting a Revision**

> *(reserved gap for screenshot)*

> **You are the only role that can do this.** Supervisors can see pending submissions but are
> refused when they attempt to approve. Two related items are also yours alone: recording
> milestones via **Mark done**, and reviewing training requests from the dashboard.

## 6.7 System Configuration

Reached from the **System Config & Feedback** card on the admin dashboard.

**Figure 55. System Configuration**

> *(reserved gap for screenshot)*

**Orientation & Portals.** Configure the three welcome video URLs, the HRIS portal link, and the
feedback survey link. Save all five with one button.

**Figure 56. Orientation and Portal Settings**

> *(reserved gap for screenshot)*

> **Please note:** until a welcome video URL is saved, employees see a "Pending" marker on that tab
> and cannot watch it. The feedback survey URL is the link included in the Certificate of
> Completion email.

**Dynamic Meeting Types.** The central list of session types. Add new ones, and delete custom ones.
The eight standard types cannot be deleted. Codes are generated from the label automatically.

**Figure 57. Meeting Type Configuration**

> *(reserved gap for screenshot)*

**Supervisor Learning Videos.** Add and remove the coaching guides that appear on the supervisor
dashboard. For each guide set a title, category, description and video URL. YouTube, Vimeo, Google
Drive, and direct video links are all supported.

**Figure 58. Supervisor Guide Video Management**

> *(reserved gap for screenshot)*

**Feedback & Export.** Survey responses submitted by employees who have completed onboarding, with
an **Export to Excel/CSV** button producing a spreadsheet of every response.

**Figure 59. Feedback Responses and Export**

> *(reserved gap for screenshot)*

## 6.8 A recommended setup order

For a new deployment, the following order avoids employees seeing an incomplete system:

1. Create the phases, in order, under **Phases & Criteria**.
2. Create the modules under **Module Creation**.
3. Link each module to its phase.
4. Add document requirements to each phase.
5. Add evaluation criteria pointing at those requirements, modules, and session types.
6. Create supervisor accounts, then assign employees to them.
7. Create employee accounts with Division and Official Start Date.
8. Configure the welcome videos, HRIS link, and feedback survey under **System Configuration**.

---

# Part 7 — Developer Guide

The Developer account exists for building and troubleshooting the system. It is **disabled in
production** — a developer account cannot sign in to the live portal — so treat it as a local and
staging tool.

**What a developer can do:** everything an administrator can do, and additionally:

- **My Checklist** — a developer has their own personal onboarding journey and checklist, in
  addition to the full admin console. Progress recorded here counts in the office-wide average.
- **Employee Tracking** runs with approval controls enabled, exactly as for an administrator.
- **Technical access** to every endpoint, bypassing all role restrictions.

Administrators and developers see the same menu apart from that one extra checklist item.

**Figure 60. Developer Workspace**

> *(reserved gap for screenshot)*

---

# Part 8 — Shared Reference

## 8.1 Glossary

| Term | Meaning |
|---|---|
| **Phase** | A stage of the onboarding journey. Phases run in order, and the employee advances automatically when the current one is complete. |
| **Module** | Assigned learning content — reading, video, or a quiz. Must be linked to a phase to be visible to employees. |
| **Lesson** | An individual step within a module. Lessons unlock in order. |
| **Requirement** | A checklist item an employee satisfies by uploading a file. |
| **Submission** | The file an employee uploads against a requirement, and its review status. |
| **Criterion** | A rule that must be satisfied for a phase to be complete. |
| **Milestone** | A named event recorded as done by an administrator, used for things the system cannot observe. |
| **Session type** | The kind of coaching session, e.g. Orientation or 3rd Month Coaching. |
| **Progress percentage** | Completed steps divided by total steps. See below. |
| **Official Start Date** | The HR-recorded date onboarding begins. Set by an administrator. |
| **Peer Partner** | An optional "buddy" assigned to support a new employee. |

## 8.2 Who can do what

| Action | Employee | Supervisor | Administrator |
|---|:--:|:--:|:--:|
| Complete modules and take quizzes | Yes | — | — |
| Upload a document for review | Yes | — | — |
| Write journal entries | Yes | — | — |
| Request professional training | Yes | — | — |
| View their own checklist and progress | Yes | — | — |
| View an assigned employee's checklist | — | Yes | Yes (all) |
| Review a submitted quiz, read-only | — | Yes | Yes |
| Approve or reject a document | — | **No** | Yes |
| Record a milestone as done | — | **No** | Yes |
| Schedule, complete, miss, postpone sessions | — | Yes | Yes |
| Add a custom session type | — | Yes | Yes |
| Delete a custom session type | — | Yes | Yes |
| Create, edit, delete user accounts | — | No | Yes |
| Assign line manager or peer partner | — | No | Yes |
| Create modules and link them to phases | — | No | Yes |
| Build phases, requirements and criteria | — | No | Yes |
| Add or remove coaching guide videos | — | No | Yes |
| Configure videos, HRIS link, feedback survey | — | No | Yes |
| Export feedback responses | — | No | Yes |

## 8.3 The standard coaching session types

| Session type | Description |
|---|---|
| **Orientation for New Employees** | The general orientation session |
| **1 on 1 Orientation with Onboarding Partner** | A one-to-one session with the assigned partner |
| **Target Setting Meeting** | Agreeing initial targets and expectations |
| **1st Month Coaching** | The first monthly coaching session |
| **3rd Month Coaching** | The three-month coaching session |
| **6th Month Coaching** | The six-month coaching session |
| **1st Year Coaching** | The one-year coaching session |
| **Oath Taking ceremony** | The official oath-taking ceremony |

Administrators and supervisors can add further types, and these become available to everyone
immediately.

## 8.4 How your progress percentage is calculated

Understanding this explains several behaviours you may notice.

**The score counts three things only:**

- modules you have completed,
- document requirements an administrator has **approved**,
- coaching sessions you have completed.

Journals and milestones do not change the percentage.

**Against those, it counts:**

- every module currently released to you,
- every document requirement in the system,
- **and every coaching session assigned to you — including any you missed or postponed.**

That last point is the one that surprises people. A missed session is not "excluded"; it stays in
the total with nothing counted towards it, so it holds your score down until the session is
actually completed. Rescheduling it and having it marked completed is what clears it.

**Two more things worth knowing:**

- A module scheduled to open on a future date is **not** counted in the total, so you are not
  penalised for something that has not been released yet.
- You reach 100% when everything in the totals is genuinely done, and the final phase is cleared.
  Rounding can occasionally display 100% slightly before the system records full completion.

**The same number is shown everywhere** — your sidebar, your dashboard, your checklist, and your
profile — and your supervisor sees exactly the same figure for you. If two places ever disagreed,
that would be a fault worth reporting.

---

*End of manual.*
