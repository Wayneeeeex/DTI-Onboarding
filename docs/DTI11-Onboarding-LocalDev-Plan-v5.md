# DTI Region XI Onboarding VLE — Local Development Plan (v5)

This is a **development-only** companion to v5, not a deployment plan. It strips out everything that only matters in production (PM2 clustering, `trust proxy`, HTTPS-only cookies, the 7-day pause concern) and focuses on what you actually need to get the stack running on your machine and iterating quickly.

---

## 1. What's Different From Production, and Why

| Concern | Production (v5) | **Local Dev (this doc)** |
|---|---|---|
| Process manager | PM2, cluster mode | Plain `node` or `nodemon` — one process, auto-restart on file save |
| Rate limiter store | Redis-backed | Redis-backed too (see §5) — but pointed at a separate dev Redis, not prod |
| Cookie `secure` flag | `true` (HTTPS required) | `false` — localhost is plain HTTP |
| Cookie `sameSite` | `strict`/`none` depending on hosting | `lax` — same-origin on localhost, no cross-site concerns yet |
| `trust proxy` | Conditional on `BEHIND_PROXY` | Off — no reverse proxy in front locally |
| Supabase connection | Session or transaction pooler depending on host | Session pooler is fine — no serverless concurrency concern locally |
| `NODE_ENV` | `production` | `development` |

---

## 2. Prerequisite: Docker Desktop

Since local Redis (§5) runs as a container, install **Docker Desktop** before anything else:

- **Windows:** Docker Desktop requires WSL2. If you don't already have it, run `wsl --install` in an admin PowerShell, reboot, then install Docker Desktop and make sure "Use the WSL 2 based engine" is checked in Settings → General.
- **Mac:** download the build matching your chip (Apple Silicon vs Intel) from Docker's site — installing the wrong one will run under Rosetta and be noticeably slower.
- **Linux:** Docker Desktop is optional there since the Docker Engine can be installed directly, but Docker Desktop's GUI is still convenient for glancing at container status without memorizing CLI flags.

Verify it's working before moving on:
```bash
docker --version
docker ps
```
`docker ps` should return an empty table (not an error) once Docker Desktop has fully started — the whale icon in your system tray/menu bar needs to say "running," not "starting."

**One practical note:** Docker Desktop must be **open and running** in the background before `docker run`/`docker compose` commands will work — unlike a system service, it doesn't start automatically on boot by default unless you enable that in Settings → General → "Start Docker Desktop when you sign in."

---

## 3. Recommended Project Setup

```bash
mkdir DTI11OnboardingProject && cd DTI11OnboardingProject
npm init -y
npm install express prisma @prisma/client bcrypt jsonwebtoken cookie-parser cors helmet compression express-rate-limit rate-limit-redis redis zod dotenv
npm install -D nodemon
npx prisma init
```

`package.json` scripts:
```json
{
  "scripts": {
    "dev": "nodemon server/server.js",
    "migrate:dev": "prisma migrate dev",
    "studio": "prisma studio"
  }
}
```

`nodemon` restarts the process on file changes — this is your dev-time substitute for PM2's auto-restart, minus the clustering (you don't want clustering while actively debugging; it makes console logs and breakpoints confusing across multiple worker processes).

---

## 4. Supabase — Use a Separate Dev Project

Don't point local development at the same Supabase project you'll eventually use for production. Create a **second, free Supabase project** specifically for dev:
- Lets you freely wipe/reseed data, run destructive migrations, and break things without any risk to real data later.
- Free tier's 7-day pause behavior (v5 §6.1) barely matters here since active development pings the DB constantly anyway.

```bash
# .env.development
DATABASE_URL="postgresql://postgres.<dev-project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:<password>@db.<dev-project-ref>.supabase.co:5432/postgres"
```

Session pooler is fine here (same as v5 originally specified) — the transaction-pooler consideration only applies once you're deploying to something serverless, not during local development.

```bash
npx prisma migrate dev --name init
```

This both applies the schema and generates the Prisma Client — your one command for "make the dev DB match the schema."

---

## 5. Schema — Identical to v5

No changes needed; copy the schema from v5 §3 directly into `prisma/schema.prisma`. Development doesn't change the data model, only how you connect to it and what's running around it.

---

## 6. Redis for Dev — Two Reasonable Options

**Option A — Local Redis via Docker Desktop (recommended):**

Rather than a one-off `docker run`, use a small `docker-compose.dev.yml` — it means the container config is checked into the repo (anyone on the project gets the same setup with one command), and Docker Desktop's **Containers** tab shows it as a named, manageable stack instead of an untracked container you'll forget the flags for.

```yaml
# docker-compose.dev.yml
services:
  redis:
    image: redis:7-alpine
    container_name: redis-dev
    ports:
      - "6379:6379"
    volumes:
      - redis-dev-data:/data
    restart: unless-stopped

volumes:
  redis-dev-data:
```

```bash
docker compose -f docker-compose.dev.yml up -d
```

```bash
# .env.development
REDIS_URL="redis://localhost:6379"
```

With this running, Docker Desktop's GUI gives you a few conveniences worth knowing about:
- **Containers tab:** start/stop `redis-dev` with a click instead of remembering `docker compose down`/`up` — useful when you just want to pause it without deleting data.
- **Exec tab:** opens a shell into the running container directly from the GUI if you want to poke at Redis with `redis-cli` without leaving the app.
- **Volumes tab:** shows `redis-dev-data` — delete this specific volume from here when you want a truly clean Redis (empty token store, empty rate-limit counters) rather than hunting for it via CLI.

Zero cost, zero risk of burning through Upstash's free-tier command quota while iterating, and wiping it (`docker compose -f docker-compose.dev.yml down -v`) resets everything cleanly between test runs.

**Option B — A separate free Upstash database for dev:**
Also fine, and matches production more closely if you're specifically testing Upstash's REST client behavior. Just don't reuse your production Upstash database for dev traffic — keep them separate so a bug in a dev script can't spam production's command quota or leave stray keys in `refresh:*`.

Either way, the token service and rate limiter code from v5 §5.1–5.2 work unmodified — only `REDIS_URL` changes between environments.

**One Docker Desktop gotcha worth flagging:** if `nodemon` can't connect to Redis and throws `ECONNREFUSED` on startup, check the whale icon first — it's almost always Docker Desktop not being fully started yet, not a code or config problem. `docker compose -f docker-compose.dev.yml up -d` will fail outright (not hang) if Docker Desktop itself isn't running.

---

## 7. Auth Cookie Adjustments for Localhost

The refresh-token cookie settings in v5 assume HTTPS in production. Locally, `localhost` is plain HTTP, so `secure: true` would silently prevent the cookie from ever being set — the browser drops `Secure` cookies over non-HTTPS connections.

```javascript
// server/controllers/authController.js
const isProd = process.env.NODE_ENV === 'production';

res.cookie('refreshToken', refreshJwt, {
  httpOnly: true,
  secure: isProd,                      // false in dev, true in prod
  sameSite: isProd ? 'strict' : 'lax', // 'lax' is fine for same-origin localhost
  maxAge: 7 * 24 * 60 * 60 * 1000
});
```

If your frontend dev server (Vite, typically `localhost:5173`) and your API (`localhost:3000`) run on different ports, that technically counts as cross-origin to the browser even though both say "localhost." `sameSite: 'lax'` still works for this in practice for top-level navigation and most fetches, but if you hit cookie issues specifically in dev, set up a Vite proxy instead of fighting cookie flags:

```javascript
// vite.config.js
export default {
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  }
};
```

This makes the browser see everything as same-origin during development, matching how v5's Option A (same-origin production deployment) behaves — one less variable to debug.

---

## 8. Server Setup for Dev

```javascript
// server/server.js
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const cookieParser = require('cookie-parser');
require('dotenv').config({ path: `.env.${process.env.NODE_ENV || 'development'}` });

const { authLimiter } = require('./middlewares/rateLimiter');

const app = express();

// No trust proxy in dev — nothing sits in front of the app locally.

app.use(helmet());
app.use(compression());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.use('/api/auth', authLimiter, require('./routes/authRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/onboarding', require('./routes/moduleRoutes'));
app.use('/api/users', require('./routes/userRoutes'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Dev server running on http://localhost:${PORT}`));

module.exports = app;
```

Note: no `express.static`/catch-all block here — in development, the frontend runs on its own Vite dev server with hot module reload, not served as a static build from Express. That block only matters once you're building `dist/` for a production deployment.

---

## 9. Seeding Test Data

Worth having from day one so you're not manually creating users/modules through the API every time you reset the dev database:

```javascript
// prisma/seed.js
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('devpassword123', 10);

  const admin = await prisma.user.create({
    data: {
      fullName: 'Dev Admin',
      email: 'admin@dev.local',
      employeeId: 'DEV-001',
      passwordHash,
      role: 'ADMIN'
    }
  });

  const employee = await prisma.user.create({
    data: {
      fullName: 'Dev Employee',
      email: 'employee@dev.local',
      employeeId: 'DEV-002',
      passwordHash,
      role: 'EMPLOYEE'
    }
  });

  await prisma.onboardingModule.createMany({
    data: [
      { title: 'Welcome & Orientation', order: 1 },
      { title: 'Data Privacy Act Training', order: 2 },
      { title: 'Systems Walkthrough', order: 3 }
    ]
  });

  console.log('Seeded:', { admin: admin.email, employee: employee.email });
}

main().finally(() => prisma.$disconnect());
```

```json
// package.json — add under "prisma"
"prisma": {
  "seed": "node prisma/seed.js"
}
```

```bash
npx prisma db seed
```

Re-run this any time you want a clean, known dev dataset after wiping the dev database.

---

## 10. Testing the Auth Flow Locally

A quick manual checklist worth running through once auth is wired up, before assuming it works:

1. `POST /api/auth/login` with seeded credentials → confirm response body has the access token, and check dev tools' Application → Cookies tab for `refreshToken` (should be present, `HttpOnly` checked, not readable via `document.cookie` in console).
2. Wait for the access token to expire (or just manually test early) → call any protected route with an expired token → confirm `401`.
3. Hit `/api/auth/refresh` → confirm a new access token comes back, and the refresh cookie value changes (rotation working) — compare cookie value before/after in dev tools.
4. `POST /api/auth/logout` → confirm the cookie is cleared and a subsequent `/refresh` call fails (revocation working, not just cookie deletion client-side).
5. Try reusing an old (already-rotated) refresh token deliberately — should fail per v5's rotation logic, and this is the case v5 flagged as worth logging.

---

## 11. Roadmap for This Phase

1. Install Docker Desktop, confirm `docker ps` works, enable "start on sign-in" if you don't want to remember to open it manually each day.
2. Set up dev Supabase project + `docker compose -f docker-compose.dev.yml up -d` for Redis, confirm `.env.development` connects to both.
3. `npx prisma migrate dev` + seed script, confirm data appears via `npx prisma studio`.
4. Build auth routes (login/refresh/logout) using v5's token service logic unchanged, with the dev cookie adjustments from §7.
5. Wire up Vite proxy so frontend and API behave as same-origin during development.
6. Walk through the manual auth checklist in §10 before moving on to onboarding module CRUD routes.
7. Once auth and core routes are stable locally, that's the point to revisit v5 (or the EC2/Cloudflare/Vercel variants) for the actual deployment target.
