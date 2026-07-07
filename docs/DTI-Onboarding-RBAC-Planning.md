# DTI Onboarding System — Role-Based Access Planning

**Status:** Draft for supervisor review
**Scope:** Admin-provisioned accounts, three-role permission model (Admin / Mentor / Employee), mentorship advice requests, module progress tracking.

---

## 1. Overview

Self-registration has been removed. All accounts (Employee and Mentor) are created exclusively by an Admin. The system defines three roles with distinct permissions:

| Role | Can do |
|---|---|
| **Admin** | Create/manage all user & mentor accounts, assign mentors to employees, create/edit/archive onboarding modules, view all employees' progress |
| **Mentor** | View their assigned mentees' module progress, receive & resolve "advice requests" from mentees |
| **Employee (Mentee)** | View their own modules & progress (VLE-style), view their assigned mentor's contact info, send advice requests to their mentor |

**Constraint for this phase:** an Employee may have exactly **one** Mentor at a time (no multi-mentor support yet).

---

## 2. Account Provisioning (No Self-Signup)

- Removed: any public `register`/`sign up` route or frontend link.
- Admin creates all accounts via `POST /api/admin/users`.
- New accounts get a temporary password and a `mustChangePassword: true` flag.
- On first login, the API returns `mustChangePassword: true`; the frontend forces a password-reset screen before the dashboard is accessible.
- Invite-via-email (token link) is a possible future upgrade but is **not** required for this phase — avoids needing transactional email infrastructure now.

---

## 3. Prisma Schema

```prisma
enum Role {
  ADMIN
  MENTOR
  EMPLOYEE
}

enum ModuleStatus {
  NOT_STARTED
  IN_PROGRESS
  COMPLETED
}

enum RequestStatus {
  PENDING
  ACKNOWLEDGED
  RESOLVED
}

model User {
  id                 String   @id @default(uuid())
  email              String   @unique
  passwordHash       String
  role               Role     @default(EMPLOYEE)
  mustChangePassword Boolean  @default(true)

  // Mentorship (self-relation, one mentor per employee)
  mentorId  String?
  mentor    User?    @relation("Mentorship", fields: [mentorId], references: [id])
  mentees   User[]   @relation("Mentorship")

  // Module progress (as an employee)
  moduleProgress UserModuleProgress[]

  // Advice requests (both directions)
  menteeRequests AdviceRequest[] @relation("MenteeRequests")
  mentorRequests AdviceRequest[] @relation("MentorRequests")

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model OnboardingModule {
  id          String    @id @default(uuid())
  title       String
  description String?
  content     Json?
  order       Int
  isArchived  Boolean   @default(false)

  // Scheduled release, set by Admin
  openAt      DateTime? // module is locked/hidden until this time; null = open immediately

  progress    UserModuleProgress[]

  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([order])
  @@index([openAt])
}

model UserModuleProgress {
  id          String       @id @default(uuid())
  userId      String
  moduleId    String
  status      ModuleStatus @default(NOT_STARTED)
  startedAt   DateTime?
  completedAt DateTime?

  user        User             @relation(fields: [userId], references: [id])
  module      OnboardingModule @relation(fields: [moduleId], references: [id])

  @@unique([userId, moduleId])
}

model AdviceRequest {
  id         String        @id @default(uuid())
  menteeId   String
  mentorId   String
  message    String?
  status     RequestStatus @default(PENDING)

  mentee     User @relation("MenteeRequests", fields: [menteeId], references: [id])
  mentor     User @relation("MentorRequests", fields: [mentorId], references: [id])

  createdAt  DateTime  @default(now())
  resolvedAt DateTime?
}
```

**Design notes:**
- Mentor is a **Role**, not just a label on any employee — since mentors get real permissions (viewing mentee progress, receiving notifications), it needs to gate access, not just describe a relationship.
- `UserModuleProgress` is a join table (not a flag on `User`) because progress is per-user, per-module.
- `AdviceRequest` is its own model (not a status flag) so a history of requests is preserved, not just the latest state.
- Module gating (can't start Module 2 before completing Module 1) is enforced in **application logic**, not database constraints — keeps it flexible if requirements change later.
- `openAt` lets the Admin schedule when a module becomes available (e.g. release Module 3 only in Week 2). A `null` value means the module is open as soon as its order-based gate is satisfied. This is a separate check from sequential gating — a module must pass **both** the "previous module completed" check **and** the "current time ≥ openAt" check before an employee can start it.

---

## 4. Endpoints by Role

### Admin
```
POST   /api/admin/users                    # create Employee or Mentor account
GET    /api/admin/users                    # list all accounts
PATCH  /api/admin/users/:userId/mentor     # assign a mentor to an employee
POST   /api/admin/modules                  # create module (incl. optional openAt schedule)
PATCH  /api/admin/modules/:id              # edit/archive module, update openAt schedule
GET    /api/admin/employees/progress       # all employees + progress %
```

### Mentor
```
GET   /api/mentor/mentees                   # list of assigned mentees
GET   /api/mentor/mentees/:id/progress      # one mentee's module progress
GET   /api/mentor/advice-requests           # requests from mentees
PATCH /api/mentor/advice-requests/:id       # acknowledge/resolve a request
```

### Employee / Mentee
```
GET  /api/me/modules                    # modules + own progress (VLE view)
POST /api/me/modules/:id/start
POST /api/me/modules/:id/complete
POST /api/me/advice-requests             # request advice -> notifies mentor
GET  /api/me/mentor                      # view own mentor's contact info
```

### Shared Auth
```
POST /api/auth/login                     # returns tokens + mustChangePassword flag
POST /api/auth/change-password           # forced on first login
```

---

## 5. Access Control Pattern

Generalized role middleware to support 3 roles:

```javascript
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}
```

Mentor routes additionally require an **ownership check** — a mentor can only view progress/requests for their own mentees:

```javascript
const mentee = await prisma.user.findFirst({
  where: { id: req.params.id, mentorId: req.user.id },
});
if (!mentee) return res.status(403).json({ error: 'Not your mentee' });
```

---

## 6. Scheduled Module Release

Admins can set a specific date/time (`openAt`) when a module becomes available, in addition to the existing sequential `order` gating. A module is only startable when **both** conditions hold:

1. The previous module (by `order`) is `COMPLETED`.
2. `now() >= openAt` (or `openAt` is `null`, meaning no schedule restriction).

```javascript
async function canStartModule(userId, module) {
  // Time-based gate
  if (module.openAt && new Date() < module.openAt) {
    return { allowed: false, reason: 'NOT_YET_OPEN' };
  }

  // Sequential gate
  if (module.order === 1) return { allowed: true };

  const prevModule = await prisma.onboardingModule.findFirst({
    where: { order: module.order - 1 },
  });
  const prevProgress = await prisma.userModuleProgress.findUnique({
    where: { userId_moduleId: { userId, moduleId: prevModule.id } },
  });

  if (prevProgress?.status !== 'COMPLETED') {
    return { allowed: false, reason: 'PREVIOUS_MODULE_INCOMPLETE' };
  }

  return { allowed: true };
}
```

On the Employee's module list (`GET /api/me/modules`), modules with `openAt` in the future should still be visible (so employees know what's coming) but shown as **locked**, with the scheduled date displayed rather than hidden entirely — this matches a typical VLE pattern (e.g. "Opens July 14").

---

## 7. Advice Request Notification (MVP approach)

- No dedicated notification table for this phase.
- Mentee submits `POST /api/advice-requests` → creates an `AdviceRequest` row with `status: PENDING`.
- Mentor dashboard fetches `GET /api/mentor/advice-requests?status=PENDING` (polling for now).
- Real-time push (WebSocket/SSE) deferred to a later polish phase — not required for the initial supervisor review.

---

## 8. Open Questions for Supervisor Review

1. **Dual role:** Should a Mentor also be able to go through their own onboarding as an Employee (dual role), or are Mentors exclusively staff who have already completed onboarding?
2. **Mentor eligibility:** Should there be a restriction on who can be assigned the Mentor role (e.g. tenure, department), or can any Admin-designated account be a Mentor?
3. **Mentor reassignment history:** Should past mentor assignments be kept for audit purposes, or is tracking only the *current* mentor sufficient?
4. **Advice request scope:** Confirmed — mentee may only send requests to their **own assigned mentor** (not any mentor in the system).
5. **One-mentor limit:** Confirmed — one mentor per employee for this phase; multi-mentor support is out of scope for now.
6. **Locked module visibility:** Should a not-yet-open module be visible to employees with its scheduled open date shown (recommended), or fully hidden until `openAt` passes?
7. **Schedule editing:** If an Admin pushes `openAt` earlier or later after employees have already seen the original date, should the system notify affected employees of the change?

---

## 9. Explicitly Deferred (Not This Phase)

- Email-based invite links for account setup.
- Real-time push notifications for advice requests.
- Multi-mentor assignment per employee.
- Mentor eligibility rules / seniority requirements.
- Audit trail of mentor reassignment history.
- Automatic reminders/notifications when a scheduled module opens.
