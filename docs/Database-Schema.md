# Database Schema & Data Flow Architecture

This document outlines the current state of our Prisma database schema and how data travels through the DTI Onboarding application from the user's browser down to the database.

---

## 1. Database Schema (Prisma)

Our database is hosted on **Supabase (PostgreSQL)** and managed via **Prisma ORM**. 

```mermaid
erDiagram
    User ||--o{ UserModuleProgress : tracks
    User ||--o| UserSettings : has
    OnboardingModule ||--o{ UserModuleProgress : contains

    User {
        String id PK "UUID"
        String fullName
        String email "UNIQUE"
        String employeeId "UNIQUE"
        String passwordHash
        Role role "EMPLOYEE or ADMIN"
    }

    UserSettings {
        String id PK "UUID"
        String userId FK "UNIQUE"
        Boolean emailNotifications
        Boolean darkMode
    }

    OnboardingModule {
        String id PK "UUID"
        String title
        String description
        Int order "Indexed for sorting"
        Boolean isArchived
    }

    UserModuleProgress {
        String id PK "UUID"
        String userId FK
        String moduleId FK
        String status "locked | in_progress | complete"
        DateTime completedAt
    }
```

### Key Schema Details:
- **`User`**: The core authentication and identity model. Roles dictate access permissions (`EMPLOYEE` vs `ADMIN`).
- **`UserSettings`**: A strict 1-to-1 relationship with `User`. If a user is deleted, their settings are deleted (`Cascade`).
- **`OnboardingModule`**: The global list of available modules. They have an `order` integer so they can be presented sequentially.
- **`UserModuleProgress`**: The junction table. It records the state of a specific user on a specific module. A user cannot have two progress records for the same module (enforced by a compound unique constraint: `@@unique([userId, moduleId])`).

---

## 2. General Request Data Flow

When a user interacts with the frontend, the data follows a strict, secure pipeline to reach the database.

1. **Frontend Request:** The React app (running on `localhost:5173`) makes a `fetch()` call to `/api/...`.
2. **Vite Proxy:** Vite intercepts the `/api` prefix and transparently proxies the request to the backend Docker container (`localhost:3000`), bypassing CORS restrictions.
3. **Express Rate Limiter:** The request hits `rateLimiter.js`. Redis checks if the IP has exceeded request limits (e.g., 5 login attempts per 15 mins). If exceeded, a `429 Too Many Requests` is returned.
4. **Auth Middleware:** If the route is protected, `authMiddleware.js` extracts the `Authorization: Bearer <token>` header, verifies the JWT signature, and attaches the `req.user` object.
5. **Controller & Prisma:** The controller (e.g., `authController.js`) handles business logic and uses the Prisma Client to query the Supabase PostgreSQL database via the connection pooler.
6. **Response:** The data is serialized to JSON and sent back up the chain to the React UI.

---

## 3. Authentication & Session Flow

We use a highly secure **Stateless (JWT) + Stateful (Redis) Hybrid** approach.

### **The Login Process:**
1. User submits Email & Password.
2. Backend verifies credentials against Prisma (`passwordHash`).
3. Backend generates **TWO** tokens:
   - **Access Token:** Short-lived (15 mins). Returned in JSON payload.
   - **Refresh Token:** Long-lived (7 days). Set as a secure, `HttpOnly` cookie.
4. **Redis Whitelisting:** A unique `tokenId` from the Refresh Token is saved in Redis.

### **Subsequent API Calls:**
1. The frontend attaches the short-lived **Access Token** to the `Authorization` header.
2. The backend simply mathematically verifies the signature (extremely fast, no DB lookup required).

### **When the Access Token Expires:**
1. The frontend attempts a request and gets a `401 Unauthorized`.
2. The frontend automatically calls the `/api/auth/refresh` endpoint.
3. The backend reads the `HttpOnly` Refresh Token cookie.
4. **Security Check:** The backend checks **Redis** to ensure this specific refresh token hasn't been revoked (e.g., by a password change or logout).
5. If valid, a brand new Access Token (and a rotated Refresh Token) are issued.

---

## 4. Schema Details & Table Plans

### `User` Table
**Plan/Purpose:** Acts as the central identity for the application. It stores authentication credentials (`passwordHash`) and core identity information. The `role` determines if they are a standard employee (can only view their own onboarding) or an admin (can view and manage others).

| Field | Type | Attributes | Description |
|---|---|---|---|
| `id` | String (UUID) | Primary Key | Unique identifier generated automatically |
| `fullName` | String | | The user's full legal name |
| `email` | String | Unique | Used for login and communications |
| `employeeId` | String | Unique | Official DTI government employee ID |
| `passwordHash` | String | | Bcrypt-hashed password |
| `role` | Enum | Default: `EMPLOYEE` | `EMPLOYEE` or `ADMIN` |
| `createdAt` | DateTime | Auto-generated | When the account was created |
| `updatedAt` | DateTime | Auto-updated | When the account was last modified |

### `UserSettings` Table
**Plan/Purpose:** Separates UI and notification preferences from the core identity model. This keeps the `User` table lightweight. If a user is deleted, their settings are automatically deleted (Cascading delete).

| Field | Type | Attributes | Description |
|---|---|---|---|
| `id` | String (UUID) | Primary Key | Unique identifier |
| `userId` | String | Foreign Key (Unique) | Links directly to the `User.id` |
| `emailNotifications`| Boolean | Default: `true` | Whether they receive email alerts |
| `darkMode` | Boolean | Default: `false` | UI theme preference |

### `OnboardingModule` Table
**Plan/Purpose:** Serves as the master catalog of all available onboarding tasks/modules. Admins will eventually have full CRUD (Create, Read, Update, Delete) access to this table to build out the onboarding curriculum. The `isArchived` flag allows soft-deleting modules without breaking historical progress records.

| Field | Type | Attributes | Description |
|---|---|---|---|
| `id` | String (UUID) | Primary Key | Unique identifier |
| `title` | String | | Name of the module (e.g., "Data Privacy") |
| `description` | String? | Optional | Detailed explanation of the module |
| `order` | Int | Indexed | Determines the sequence they are presented |
| `isArchived` | Boolean | Default: `false` | Soft-delete flag for deprecated modules |
| `createdAt` | DateTime | Auto-generated | When the module was created |

### `UserModuleProgress` Table (Junction Table)
**Plan/Purpose:** Maps a `User` to an `OnboardingModule` to track their individual state. This is the heart of the onboarding tracking system. It ensures a user can only have one progress state per module using a compound unique key `[userId, moduleId]`.

| Field | Type | Attributes | Description |
|---|---|---|---|
| `id` | String (UUID) | Primary Key | Unique identifier |
| `userId` | String | Foreign Key | Links to `User.id` |
| `moduleId` | String | Foreign Key | Links to `OnboardingModule.id` |
| `status` | String | Default: `"locked"` | Enum-like string (`locked`, `in_progress`, `complete`) |
| `completedAt` | DateTime?| Optional | Timestamp of when they finished it |
