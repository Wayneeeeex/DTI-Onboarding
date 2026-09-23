# AGENTS.md — DTI Onboarding

## How this repo actually runs
- One deploy: `server/server.js` (Express 5) serves **both** `/api/*` and the prebuilt frontend from `dist/` (`express.static(.../dist)` + SPA fallback for non-API GETs). Port defaults to `3000`.
- Dev split: `npm run dev` → Vite on `5173` (LAN host enabled, proxies `/api` and `/uploads` to `localhost:3000`); `npm run dev:server` → `nodemon server/server.js`.
- **After any `src/` change you must run `npm run build` and commit `dist/`** — `.gitignore` deliberately leaves `/dist` unignored for NAS deploys. If UI looks stale after deploy, suspect missing rebuild or browser cache (hard-refresh).
- Backend route layout: `server/server.js` mounts `/api/auth /api/admin /api/modules /api/supervisor /api/me /api/users /api/files /api/heroai` (+ `GET /api/health`).

## Database — verify before writing SQL
- MySQL via `mysql2/promise` raw SQL only (`server/utils/db.js`: `query`/`queryOne`, pool with `dateStrings: true` so DATETIME arrives as `"YYYY-MM-DD HH:MM:SS"` strings — never a Date object; don't add UTC conversions).
- `@prisma/client` is installed but **unused** — `postinstall` skips `prisma generate`. `prisma/schema.prisma` drifts; trust `schema.sql`.
- `schema.sql` is the source of truth; `migrations/` has single manual files and **no migration runner** — new SQL must be applied by hand on the NAS (see `docs/setup/NAS-DEPLOYMENT.md` §5 step 3b). Always re-check column names in `schema.sql` before writing INSERT/UPDATE — recent breakage: `Quiz` has **no `createdAt` column** (`cab635a`), and `User` has **no `settings` column** (use `UserSettings` table).
- Every INSERT must supply an explicit string PK: `import { genId } from '../utils/db.js'` → `genId()` (`crypto.randomUUID()`). MySQL tables do not auto-generate IDs.
- Phase-gating logic lives in `server/services/phaseAdvancement.js` (criteria AND-ed). Module↔phase link is a `Requirement` row with `phaseId + moduleId` (`type=MODULE_COMPLETION`); `UNIQUE(requirementId,userId)` on submissions means one file slot per requirement — use separate rows for multi-file needs.

## Commands
- `npm run dev` / `npm run dev:server` / `npm run build` / `npm run preview` / `npm run lint` (`eslint .`). No test, typecheck, or formatter script — Prettier config (`.prettierrc`) is editor-only.
- Verify backend edits with `node --check server/<file>.js`; verify frontend with `npm run build`.
- `npm run seed` → `node server/seed.js` (seeded accounts/data; check file before relying on it).

## Env & services
- `.env` is gitignored and never committed. NAS needs at minimum `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` (+ `JWT_ACCESS_SECRET` in docker). `server.js` loads `.env` then overlays `.env.${NODE_ENV}` when not development.
- Frontend API base: `VITE_API_BASE_URL` in `src/lib/api.js`, defaults to `/api` — unset locally is fine.
- HeRO AI chat is an Express proxy (`server/routes/heroaiRoutes.js`) to a separate Python FastAPI service (`server/heroai/web_api.py`) at `HEROAI_URL` (default `http://127.0.0.1:8002`, 60s chat timeout). If the Python service is down the proxy returns 503/degraded JSON — test `GET /api/heroai/health` before debugging chat UI (`src/components/ChatWidget.jsx`).
- Upload dirs (`public/uploads/`, `server/uploads/`, `/uploads/`) are gitignored; never `git clean -fdx` on NAS.

## Quirks that bite
- Express 5: no `'*'` wildcard routes — SPA fallback is an `app.use()` guard in `server.js`. Keep that pattern.
- Helmet has `contentSecurityPolicy: false, hsts: false` for intranet HTTP (NAS) — don't re-enable without HTTPS.
- `VITE_API_BASE_URL` must be `/api`-relative in NAS/docker builds; `.env.example` pointing at `localhost:5000` is stale.
- New/changed backend routes require a backend restart (locally nodemon does it; NAS needs `pkill -f 'node server/server.js'` + `nohup`). Symptom of a missed restart: new route 404s while old routes work.
- `Dockerfile` runs `npx prisma generate` + `npm run build` at image build; `docker-compose.nas.yml` seeds DB from `schema.sql` on first MySQL init only.

## Git / deploy
- History is direct pushes to `main` with `fix:`/`feat:` prefixes (`git log --oneline`). `docs/guidelines/Branching-and-Git-Workflow.md` describes a `develop` + `[name]-dev` flow, but no `develop` branch exists — follow the `main`-push convention already in history unless told otherwise.
- Deploy runbook: `docs/setup/NAS-DEPLOYMENT.md` (§5 one-liner: pull → conditional `npm install` → `npm run build` → `nohup node server/server.js` → `curl /api/health`; §7 rollback; §8 troubleshooting). No pm2 on NAS; health-check + browser hard-refresh after every deploy.

## Layout
- Frontend: `src/App.jsx` entry; `src/app/{admin,auth,dashboard,supervisor}/`, `src/components/`, `src/lib/api.js` (API client), `src/hooks/`.
- Backend: `server/{server.js,routes/,controllers/,services/,middlewares/,utils/}`; Python AI: `server/heroai/`.
