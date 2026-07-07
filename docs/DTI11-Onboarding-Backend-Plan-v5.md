# DTI Region XI Onboarding VLE — Backend Architecture & Implementation Plan (v5)

Revision of v4, adding operational clarifications about Supabase's free-tier connection limits and inactivity pause behavior — relevant if this is deployed on Supabase's free tier rather than a paid plan.

---

## 1. Technology Stack (PERN)

- **Database:** PostgreSQL, hosted on **Supabase**
- **File Storage:** **Supabase Storage** (IDs, signed documents, etc.) — access control enforced in the app layer, not via RLS (see §6.3)
- **Web Framework:** Express.js
- **Frontend:** React (via Vite)
- **Runtime:** Node.js
- **ORM:** Prisma (singleton client, see §4)
- **Authentication:** Short-lived JWT (Access) + `httpOnly` Refresh Token, with server-side revocation
- **Hardening:** `helmet`, `compression`, `express-rate-limit` (Redis-backed store)
- **Process Management:** PM2 (cluster mode)
- **Caching / Shared State:** Redis (Upstash Serverless Redis) — backs the cache, rate limiter, and refresh-token store

---

## 2. Monolithic Project Structure

```text
DTI11OnboardingProject/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── server/
│   ├── controllers/            # Business logic & Prisma queries
│   ├── middlewares/             # auth, errorHandler, rateLimiter, rbac
│   ├── routes/                  # Separated by scope (admin vs. employee)
│   ├── services/                # Redis (cache, rate limit, token store), Supabase Storage
│   ├── utils/
│   │   ├── db.js                # Prisma Client singleton
│   │   └── redis.js             # Redis client singleton
│   └── server.js
├── src/
├── dist/
├── .env
└── package.json
```

---

## 3. Database Schema (Prisma)

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

generator client {
  provider = "prisma-client-js"
}

model User {
  id           String   @id @default(uuid())
  fullName     String
  email        String   @unique
  employeeId   String   @unique
  passwordHash String
  role         Role     @default(EMPLOYEE)

  settings     UserSettings?
  progress     UserModuleProgress[]

  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

enum Role {
  EMPLOYEE
  ADMIN
}

model UserSettings {
  id                 String  @id @default(uuid())
  userId             String  @unique
  user               User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  emailNotifications Boolean @default(true)
  darkMode           Boolean @default(false)
}

model OnboardingModule {
  id          String   @id @default(uuid())
  title       String
  description String?
  order       Int
  isArchived  Boolean  @default(false) // Soft delete — preserves audit trail
  progress    UserModuleProgress[]

  createdAt   DateTime @default(now())

  @@index([order])
}

model UserModuleProgress {
  id          String    @id @default(uuid())
  userId      String
  moduleId    String
  status      String    @default("locked") // locked | in_progress | complete
  completedAt DateTime?

  user        User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  module      OnboardingModule @relation(fields: [moduleId], references: [id], onDelete: Restrict)

  @@unique([userId, moduleId])
  @@index([userId])
}
```

**Important — soft delete must be filtered everywhere it matters:** any query that computes progress percentage (completed modules / total modules) must include `where: { isArchived: false }` on the module count. Otherwise an archived module keeps inflating the denominator forever, since it still exists as a row, just hidden from the active list.

```javascript
const totalActiveModules = await prisma.onboardingModule.count({
  where: { isArchived: false }
});
```

---

## 4. Database Connection & Client Management

```javascript
// server/utils/db.js
const { PrismaClient } = require('@prisma/client');

const prisma = global.prisma || new PrismaClient();
if (process.env.NODE_ENV === 'development') global.prisma = prisma;

module.exports = prisma;
```

Prevents connection exhaustion from hot-reload-created Prisma Client instances during local development.

**Free-tier connection ceiling to be aware of:** Supabase's free tier caps direct database connections at 60, with 200 available through the Supavisor pooler. Since §6.1 already routes the app's runtime traffic through the pooled `DATABASE_URL`, this ceiling isn't something PM2 cluster mode is likely to hit at this project's scale — but it's worth knowing the number exists if connection errors ever show up under load, since it points at whether a query path is accidentally using `DIRECT_URL` instead of the pooled connection.

---

## 5. Security & Authentication Flow

### 5.1 Redis Client Singleton

```javascript
// server/utils/redis.js
const { createClient } = require('redis');

const redisClient = createClient({ url: process.env.REDIS_URL });
redisClient.on('error', (err) => console.error('Redis error:', err));

let connected = false;
async function getRedisClient() {
  if (!connected) {
    await redisClient.connect();
    connected = true;
  }
  return redisClient;
}

module.exports = { redisClient, getRedisClient };
```

### 5.2 Redis-Backed Rate Limiting

The v3 draft referenced Redis for rate-limit counters but the limiter code never actually used it — meaning under PM2 cluster mode, each worker process kept its own separate in-memory counter. A "5 attempts per 15 minutes" limit effectively became `5 × number of CPU cores`, since an attacker gets round-robined across workers. Fixed by explicitly wiring a Redis store:

```javascript
// server/middlewares/rateLimiter.js
const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis').default;
const { redisClient } = require('../utils/redis');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  store: new RedisStore({
    sendCommand: (...args) => redisClient.sendCommand(args)
  })
});

module.exports = { authLimiter };
```

### 5.3 Proxy-Aware Rate Limiting — conditional

```javascript
// Only enable if the app is actually deployed behind a reverse proxy
// (Nginx, load balancer, hosting provider's routing layer).
if (process.env.BEHIND_PROXY === 'true') {
  app.set('trust proxy', 1);
}
```

**Why conditional:** `trust proxy` tells Express to read the real client IP from the `X-Forwarded-For` header. This is correct and necessary when a proxy sits in front. But if the Node process is ever exposed directly to the internet without a proxy, trusting that header lets anyone spoof their IP and trivially bypass the rate limiter. Confirm the actual deployment topology before enabling this, and don't just set it by default.

### 5.4 JWT Refresh Flow — with Revocation

Two tokens:
- **Access Token (15 min):** JSON body on login, held in React state, sent on every API request.
- **Refresh Token (7 days):** `httpOnly`, `SameSite=Strict` cookie. Not readable by JS, so protected from XSS.

**Server-side revocation.** A signed JWT alone can't be invalidated before it expires. If a refresh token leaks, there's no way to kill it early without a server-side record. Fix: store a reference to each issued refresh token in Redis, and check/rotate on every use.

```javascript
// server/services/tokenService.js
const { redisClient } = require('../utils/redis');
const crypto = require('crypto');

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

async function storeRefreshToken(userId, tokenId) {
  await redisClient.set(`refresh:${userId}:${tokenId}`, '1', { EX: REFRESH_TTL_SECONDS });
}

async function isRefreshTokenValid(userId, tokenId) {
  const exists = await redisClient.get(`refresh:${userId}:${tokenId}`);
  return Boolean(exists);
}

async function revokeRefreshToken(userId, tokenId) {
  await redisClient.del(`refresh:${userId}:${tokenId}`);
}

function newTokenId() {
  return crypto.randomUUID();
}

module.exports = { storeRefreshToken, isRefreshTokenValid, revokeRefreshToken, newTokenId };
```

**Flow:**
1. **Login:** issue access token + refresh token (embed a `tokenId` claim in the refresh JWT). Store `tokenId` in Redis under the user's key.
2. **`/api/auth/refresh`:** verify the refresh JWT signature, then check `isRefreshTokenValid(userId, tokenId)` against Redis. If valid: **rotate** — revoke the old `tokenId`, issue a brand-new refresh token with a new `tokenId`, store the new one. This means a stolen refresh token can only be replayed once before the legitimate rotation invalidates it (or, if the attacker uses it first, the legitimate user's next refresh attempt will fail — a detectable signal worth logging).
3. **`/api/auth/logout`:** call `revokeRefreshToken` immediately, so the token is dead well before its 7-day expiry, and clear the cookie.

```javascript
// server/server.js
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { authLimiter } = require('./middlewares/rateLimiter');

const app = express();

if (process.env.BEHIND_PROXY === 'true') {
  app.set('trust proxy', 1);
}

app.use(helmet());
app.use(compression());
app.use(cors({ origin: process.env.CLIENT_ORIGIN, credentials: true }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.use('/api/auth', authLimiter, require('./routes/authRoutes'));
app.use('/api/admin', require('./routes/adminRoutes')); // Strictly RBAC protected
app.use('/api/onboarding', require('./routes/moduleRoutes'));
app.use('/api/users', require('./routes/userRoutes'));

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../dist'), { maxAge: '1y' }));
  app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../dist', 'index.html'));
  });
}

module.exports = app;
```

---

## 6. Hosting & Environment Variables

### 6.1 Supabase — Database

- **Pooled (`DATABASE_URL`):** Supavisor, port `5432` with `?pgbouncer=true`. Used by the running Express app.
- **Direct (`DIRECT_URL`):** unpooled, port `5432`. Used exclusively by `prisma migrate` commands.

**If running on Supabase's free tier**, two operational limits are worth planning around — neither is a request quota (API requests are unlimited on free), but both affect uptime and connection behavior:

- **Connection ceiling:** 60 max direct connections, 200 through the pooler. Not a practical constraint here since the app already uses the pooled URL, but worth knowing if a connection-related error ever surfaces, since it usually means something bypassed the pooler.
- **7-day inactivity pause:** a free Supabase project pauses automatically after 7 straight days with no *database* activity (not dashboard visits — actual queries). The next request after a pause takes roughly 30 seconds to wake the project back up. For an onboarding tool likely used somewhat continuously as new hires come through, this may never actually trigger — but if usage is expected to go quiet for a week or more at any point, a lightweight keep-alive (a scheduled query every 3–4 days, via GitHub Actions or any free cron service, against a trivial `ping` table) avoids the wake-up delay entirely. If avoiding this pause matters for a live, user-facing deployment regardless of traffic patterns, that's specifically what Supabase's paid Pro tier removes.

### 6.2 Upstash — Redis

Backs three things simultaneously: rate-limit counters, cache, and the refresh-token store. Required because PM2 cluster mode runs multiple independent Node processes that don't share memory — without an external store, each worker would have its own inconsistent view of all three.

```bash
# .env
DATABASE_URL="postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres"

REDIS_URL="rediss://default:<password>@<upstash-endpoint>.upstash.io:6379"

JWT_ACCESS_SECRET="<generate a strong random secret>"
JWT_REFRESH_SECRET="<generate a different strong random secret>"

CLIENT_ORIGIN="https://your-production-domain.example"
BEHIND_PROXY="true"   # only if actually deployed behind Nginx/a load balancer
```

Upstash's own free tier (500K commands/month, 256MB storage, no card required, no time limit) covers the rate limiter and token store comfortably at this project's expected traffic.

### 6.3 Supabase Storage — Access Control Boundary

**Important clarification:** since this app authenticates users through its own JWT system (not Supabase Auth), Prisma and any direct Storage SDK calls connect as a Postgres/service role — this **bypasses Supabase Row Level Security entirely**, because RLS policies are normally written against `auth.uid()` from Supabase's own auth system, which this app isn't using. In practice this means:
- Do not assume a Storage bucket is "protected" because RLS is enabled in the Supabase dashboard — it isn't enforced for this app's access pattern.
- All authorization checks (who can view/upload/delete a given document) must be implemented explicitly in the Express/Prisma layer, before any Storage SDK call is made.

---

## 7. Deployment: PM2 Cluster Mode

```bash
pm2 start server/server.js -i max --name dti-11-vle
```

One Node process per CPU core; auto-restart on crash. Relies on the Redis-backed rate limiter, cache, and token store described above so that behavior is consistent across all workers.

---

## 8. Open Items

- **`onDelete: Restrict` on `UserModuleProgress → OnboardingModule`:** since modules are soft-deleted via `isArchived` rather than hard-deleted, this constraint is a safety net that's unlikely to ever trigger in normal operation — worth knowing it's not doing active work, but harmless to keep.
- **Refresh-token replay detection:** if a refresh attempt fails because a `tokenId` was already rotated out (i.e., someone else used it first), that's a signal worth logging/alerting on rather than silently rejecting.
- **File upload validation:** confirm allowed file types/sizes for Supabase Storage uploads (IDs, signed forms) before wiring the SDK in Phase 3.
- **Keep-alive decision:** confirm actual expected usage gaps before deciding whether the 7-day pause workaround (§6.1) is worth setting up, versus just accepting an occasional 30-second cold start.

---

## 9. Roadmap to Execution

1. **Phase 1 — Infrastructure & Config**
   - Create Supabase project (DB & Storage) and Upstash Redis database.
   - Set up `utils/db.js` and `utils/redis.js` singletons.
   - Run `npx prisma migrate dev --name init` using `DIRECT_URL`.
2. **Phase 2 — Auth Core (Strict Security)**
   - `/login`: issue Access Token (JSON) + Refresh Token (`httpOnly` cookie), store `tokenId` in Redis.
   - `/refresh`: verify + validate against Redis, rotate token, reject/log on reuse of an already-rotated token.
   - `/logout`: revoke the stored `tokenId` immediately.
   - Redis-backed `authLimiter` wired into `/api/auth` routes.
   - RBAC middleware (`req.user.role === 'ADMIN'`).
3. **Phase 3 — Content & Storage**
   - `OnboardingModule` endpoints with soft-delete (`isArchived`) logic, filtered correctly in all progress calculations.
   - Supabase Storage SDK integration, with authorization checks enforced in Express before any Storage call (per §6.3).
4. **Phase 4 — Caching & Clustering**
   - Wire Upstash Redis into caching services.
   - Confirm `BEHIND_PROXY` setting matches actual deployment topology before enabling `trust proxy`.
   - Test PM2 cluster mode locally, confirm rate limiter and token store behave consistently across workers.
   - Decide on a keep-alive ping for Supabase's 7-day pause, if warranted by expected usage gaps.
5. **Phase 5 — Frontend Integration**
   - Axios interceptor: catch `401`, hit `/refresh` silently, retry original request once.
   - Verify compression/security headers in browser network tab, confirm CORS with credentials in production.
