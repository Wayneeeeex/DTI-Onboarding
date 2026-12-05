# 🛠️ Technology Stack & Deployment Guide

This document outlines the core technologies used in our application and how the application is deployed.

## 1. Core Technologies

### 🐬 MySQL 8 (Database)
**What it is:** MySQL is a widely used open-source relational database management system. It stores structured data and enforces relationships, indexes, and constraints.
**How we use it:** It is our primary relational data store for users, onboarding records, modules, requirements, submissions, sessions, and all other application data. The backend talks to it through `mysql2/promise` using raw SQL (`server/utils/db.js`) — there is no ORM in the query path. `schema.sql` is the source of truth for the schema, and one-off SQL changes live in `migrations/` and are applied by hand (`mysql ... < migrations/NNN-name.sql`). The pool sets `dateStrings: true`, so `DATETIME` values arrive as `"YYYY-MM-DD HH:MM:SS"` strings.

### ⚡ Supabase Storage (File Uploads Only)
**What it is:** Supabase is an open-source Firebase alternative. We do **not** use its database, authentication, or real-time features.
**How we use it:** Only its object storage, through `@supabase/supabase-js` (`server/utils/supabaseAdmin.js`), to create signed upload URLs for employee/admin documents and signed download URLs for stored files. It is configured with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; when those are missing the code warns and falls back to local paths or attached data. Uploaded files can alternatively live on the local/NAS filesystem (`public/uploads/`, `server/uploads/`).

### 🚀 Node.js & Express.js (Backend)
**What it is:** Node.js is a JavaScript runtime built on Chrome's V8 engine; Express is a minimal Node.js web framework.
**How we use it:** `server/server.js` (Express 5) hosts every API route under `/api/*` and also serves the prebuilt React app from `dist/`. It runs business logic, handles uploads and authentication, and communicates with MySQL.

### ⚛️ React & Vite (Frontend)
**What it is:** React is a component-based UI library. Vite is the frontend build tool and dev server.
**How we use it:** React powers the Single Page Application. Vite provides the local dev server with hot-module replacement (`npm run dev`, port 5173, proxying `/api` and `/uploads` to the backend on 3000) and produces the production bundle (`npm run build`) in `dist/`. Because the NAS serves `dist/`, a frontend change is not live until it is rebuilt and committed.

### 🔴 Redis (Not Required)
**What it is:** Redis is an in-memory data store often used for caching, sessions, and rate limiting.
**How we use it:** It is not required in the current deployment. `server/utils/redis.js` is a no-op stub, refresh tokens and sessions are stored in MySQL (`RefreshToken`, `AuthSession`), and rate limiting uses Express's in-memory store (`server/middlewares/rateLimiter.js`). A Redis-backed store can be added later if the app is scaled to multiple server instances.

## 2. Security & Utilities

- **bcrypt / bcryptjs:** Cryptographic libraries used for securely hashing user passwords before storing them.
- **jsonwebtoken (JWT):** Short-lived access tokens plus rotating refresh tokens, bound to a server-side session.
- **helmet:** Security middleware that sets HTTP headers to mitigate common web vulnerabilities. CSP and HSTS are intentionally disabled for intranet HTTP on the NAS.
- **zod:** Schema validation for incoming API request bodies.
- **cors:** Controls which origins may call the API.
- **express-rate-limit:** In-memory rate limiting for authentication endpoints.

---

## 3. Deployment Plan

The application is a **monolith**: one Express process serves both the `/api/*` backend and the prebuilt frontend from `dist/`. The production target is the DTI NAS, not a PaaS.

### Phase 1: Database Provisioning (MySQL)
1. **Provision MySQL** on the NAS or as a Docker service (the dev Compose file uses `mysql:8`).
2. On first setup, initialize the database from `schema.sql`.
3. Set `DATABASE_URL` (for example `mysql://user:password@host:3306/dti_onboarding`).
4. For every update that ships a new file in `migrations/`, apply it manually **before** restarting the backend:
   `mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < migrations/NNN-name.sql`
   There is no migration runner.

### Phase 2: Application Deployment (NAS / Docker)
1. **Build the frontend** wherever you have the source: `npm install` then `npm run build`. Commit `dist/` together with `src/` changes.
2. **Configure environment variables** in `.env` (never committed): at minimum `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and optionally `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`, SMTP settings, and `HEROAI_URL`.
3. **Run the server** with `node server/server.js` (no pm2 on the NAS) or through Docker Compose. The process listens on `PORT` (default 3000) and serves both the API and the SPA.
4. **Verify** with `curl http://<host>:3000/api/health`.

### Phase 3: Updates, Rollback & CI/CD
1. **Deploy:** pull `main` on the NAS, run `npm install` only if dependencies changed, run `npm run build` if `src/` changed, apply pending migrations, restart the Node process (`pkill -f 'node server/server.js'` followed by `nohup node server/server.js`), then check `/api/health`.
2. **Browser check:** hard-refresh after every deploy; a stale UI usually means a missing rebuild or browser cache.
3. **Rollback:** check out the previous commit, rebuild if needed, restart, and verify health.
4. **Repository flow:** commits go directly to `main` with `feat:` / `fix:` prefixes. GitHub holds the source; the NAS pulls from it.

See `docs/setup/NAS-DEPLOYMENT.md` for the full runbook, migration list, and troubleshooting.
