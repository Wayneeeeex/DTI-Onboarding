# DTI Region XI Onboarding VLE — AWS EC2 + Supabase Deployment Plan

This variant keeps **Supabase** for the database and file storage (managed backups, no self-hosted Postgres), and moves the **app itself** onto an **AWS EC2** instance instead of Vercel or a NAS. This is the middle ground: full PM2 clustering like the original v5 plan, a real persistent server (no serverless quirks), while still offloading DB uptime/backups to Supabase.

---

## 1. What Changes From v5, and Why

v5 was written assuming a persistent Node process, so most of it carries over unchanged. The pieces that need adjusting are specifically the ones the Vercel discussion changed — EC2 reverses those back:

| Concern | Vercel (serverless) | **EC2 (this plan)** |
|---|---|---|
| Supabase connection mode | Transaction pooler (6543) | **Session pooler (5432)** — reverted, matches v5 |
| PM2 clustering | Not applicable | **Fully applies**, exactly as v5 §7 |
| Redis client | Upstash REST (HTTP) required | Upstash REST **or** self-hosted Redis on the same instance |
| Frontend/backend origin | Cross-origin by default | **Can be same-origin** if you serve the frontend from Express directly |
| Firewall model | N/A (managed) | **Security Groups** |
| Free tier | Ongoing (with Hobby caveats) | **12 months only**, then billed |

---

## 2. Technology Stack

- **Database:** PostgreSQL — Supabase (unchanged)
- **File Storage:** Supabase Storage (unchanged)
- **Compute:** AWS EC2 (`t3.micro` or `t3.small` is enough at this scale)
- **Web Framework:** Express.js
- **Frontend:** React (Vite) — served either from the same Express app or separately from Cloudflare Pages (§6)
- **ORM:** Prisma
- **Process Management:** PM2, cluster mode
- **Cache / Rate Limiter / Refresh Token Store:** Redis — Upstash (recommended) or self-hosted on the instance
- **Reverse Proxy / TLS:** Nginx + Let's Encrypt, or an AWS Application Load Balancer + ACM certificate

---

## 3. Database Connection — Reverted to Session Pooler

```bash
# .env
DATABASE_URL="postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres"
```

**Why this reverts:** the transaction pooler exists specifically for environments that open many short-lived connections (serverless functions). EC2 runs a small, stable number of persistent Node processes under PM2 — the session pooler is the correct fit here, and using the transaction pooler for a long-running app risks subtle issues with prepared statements and transactions Prisma depends on. `DIRECT_URL` still exists solely for `prisma migrate` commands, unchanged from v5.

Supabase's free-tier connection ceiling (60 direct / 200 pooled) still applies exactly as noted in v5 §4 — PM2 clustering on a `t3.micro`/`t3.small` won't come close to it.

---

## 4. PM2 Cluster Mode — Unchanged From v5

```bash
pm2 start server/server.js -i max --name dti-11-vle
```

Runs exactly as written in v5 §7. EC2 gives you real, dedicated CPU cores (2 vCPUs on a `t3.small`), so clustering has a genuine payoff here, unlike a constrained free-tier host.

---

## 5. Redis — Two Valid Options

### Option A: Keep Upstash (recommended to start)
No code changes from v5 — the same `@upstash/redis`/REST-based setup, or the TCP `redis` client from v4/v5 both work fine from EC2 since it holds persistent connections without issue. Upstash's free tier (500K commands/month) still comfortably covers this project's traffic, and you keep zero operational burden for this piece.

### Option B: Self-host Redis on the same EC2 instance
Only worth doing if you want to eliminate every external dependency besides Supabase. Run it as a container or system service alongside the app:

```bash
docker run -d --name redis --restart unless-stopped \
  -p 127.0.0.1:6379:6379 \
  redis:7-alpine redis-server --requirepass <strong-password>
```

Note the bind to `127.0.0.1` — this keeps Redis reachable only from the EC2 instance itself, not the public internet, without needing a Security Group rule to enforce it (defense in depth: do both).

```bash
REDIS_URL="redis://:<password>@127.0.0.1:6379"
```

**Trade-off, same as the NAS plan:** free either way, but self-hosting means you own Redis's uptime and persistence config; Upstash means one less thing to babysit for a small ongoing free-tier cost of nothing.

---

## 6. Frontend: Same-Origin or Still Cloudflare Pages?

Since EC2 is a full server, you get a choice the Vercel plan didn't offer:

**Option A — Serve the frontend from the same Express app (simplest):**
```javascript
// server/server.js — same block as v5, unchanged
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../dist'), { maxAge: '1y' }));
  app.get('*', (req, res) => {
    res.sendFile(path.resolve(__dirname, '../dist', 'index.html'));
  });
}
```
With this, frontend and API share one origin. The entire `SameSite=None` / third-party-cookie / shared-parent-domain discussion from the Cloudflare question **disappears** — go back to `SameSite=Strict` on the refresh cookie, exactly as v5 originally had it. Simpler, fewer moving parts, no CDN edge caching for static assets though.

**Option B — Keep the frontend on Cloudflare Pages separately:**
Still valid if you want Cloudflare's edge network for the static assets specifically. In that case, everything from the earlier Cloudflare discussion still applies unchanged: `SameSite=None; Secure` with `credentials: 'include'` on the frontend, or better, the shared-parent-domain approach (`app.yourdomain.gov.ph` + `api.yourdomain.gov.ph`) so the cookie is treated as same-site.

There's no wrong answer here — Option A is less to manage, Option B is faster for users geographically far from wherever your EC2 instance's AWS region is.

---

## 7. Security Groups — the EC2 Equivalent of "Which Ports to Forward"

Same principle as the NAS plan's port-forwarding section, different tool. Configure the instance's Security Group:

| Port | Source | Purpose |
|---|---|---|
| 443 (HTTPS) | `0.0.0.0/0` | Public app traffic |
| 80 (HTTP) | `0.0.0.0/0` | Redirect to HTTPS only (Let's Encrypt/Certbot needs this for renewal) |
| 22 (SSH) | Your IP only, not `0.0.0.0/0` | Admin access |
| 6379 (Redis, if self-hosted) | Not exposed at all — bind to `127.0.0.1` per §5 | Internal only |

Postgres itself isn't on this instance at all (it's on Supabase), so there's no equivalent 5432 rule to worry about here — one less thing than the full self-hosted NAS plan needs.

---

## 8. TLS: Two Paths

**Path A — Nginx + Let's Encrypt on the instance itself** (same as the NAS approach):
```nginx
server {
    listen 443 ssl;
    server_name api.yourdomain.gov.ph;

    ssl_certificate     /etc/letsencrypt/live/api.yourdomain.gov.ph/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.yourdomain.gov.ph/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Set `BEHIND_PROXY=true` in `.env` so v5's conditional `trust proxy` logic (§5.3) picks up the real client IP from Nginx correctly.

**Path B — AWS Application Load Balancer + ACM certificate:**
More AWS-native, removes manual cert renewal entirely (ACM auto-renews), costs a small amount per hour for the ALB itself (not covered by EC2's free tier). Worth it if you want to stop thinking about TLS renewal; unnecessary complexity if Path A's `certbot renew` cron job is fine with you.

---

## 9. Environment Variables — Full Picture

```bash
# .env
DATABASE_URL="postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres"

REDIS_URL="rediss://default:<password>@<upstash-endpoint>.upstash.io:6379"
# or, if self-hosting per §5 Option B:
# REDIS_URL="redis://:<password>@127.0.0.1:6379"

JWT_ACCESS_SECRET="<generate a strong random secret>"
JWT_REFRESH_SECRET="<generate a different strong random secret>"

CLIENT_ORIGIN="https://api.yourdomain.gov.ph"   # same-origin if using §6 Option A
BEHIND_PROXY="true"                              # Nginx or ALB sits in front either way
NODE_ENV="production"
```

---

## 10. The 12-Month Free Tier — Plan for the Cliff

Unlike Supabase's free tier (ongoing, just with a 7-day pause behavior) or the NAS plan (genuinely free forever, hardware already owned), **AWS's free tier is time-limited**: 750 hours/month of a `t2.micro`/`t3.micro` for 12 months from account creation, after which billing starts automatically — roughly $7–10/month for a small instance kept running continuously. This isn't a "maybe" — it's a certainty on a fixed calendar, worth flagging now so it's budgeted for rather than a surprise a year in.

---

## 11. Roadmap

1. **Phase 1 — Instance & Network Setup**
   - Launch EC2 instance (`t3.micro` to start), configure Security Group per §7.
   - Point a domain/subdomain at the instance's Elastic IP.
   - Set up Nginx + Certbot (Path A) or ALB + ACM (Path B) for TLS.
2. **Phase 2 — App Deployment**
   - Clone repo, install dependencies, set `.env` with session-pooler `DATABASE_URL`.
   - Run `npx prisma migrate deploy` using `DIRECT_URL`.
   - Decide Redis: Upstash (default) or self-hosted container per §5.
3. **Phase 3 — Process Management**
   - Install PM2, run in cluster mode (`-i max`), configure PM2 startup script so the app survives an instance reboot (`pm2 startup` + `pm2 save`).
4. **Phase 4 — Frontend Decision**
   - Choose §6 Option A (same-origin, simplest) or Option B (Cloudflare Pages, edge-cached) and configure `CLIENT_ORIGIN`/cookie settings accordingly.
5. **Phase 5 — Verification**
   - Confirm rate limiter and refresh-token store behave consistently across PM2 workers (same check as v5 Phase 4).
   - Load-test lightly to confirm the `t3.micro`/`t3.small` size is adequate before relying on it for real onboarding traffic.
   - Set a calendar reminder well before the 12-month free-tier mark (§10) to budget for ongoing EC2 cost.
