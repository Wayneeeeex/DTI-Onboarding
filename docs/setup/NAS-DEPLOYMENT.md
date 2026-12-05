# NAS Deployment Runbook — DTI Onboarding

> How to ship a fix from a dev PC to the NAS, and how to update / roll back the NAS.
> Keep this file next to the code so anyone (even without the usual deploy person) can follow it.

## 1. How deployment on the NAS works

- The NAS runs **one process**: `node server/server.js` (default port **3000**).
- That Express server serves **both** the API (`/api/...`) **and** the frontend from the pre-built `dist/` folder (see `server/server.js`: `express.static(.../dist)` + SPA fallback).
- `dist/` is **committed to git** (`.gitignore` has `/dist` commented out — on purpose, "committed for NAS deployment").
- In practice, this NAS has vite installed and **rebuilds `dist/` itself** as part of every deploy (`npm run build` runs on the NAS, see Section 5). Committing a rebuilt `dist/` from the dev PC before pushing (Section 4) is still fine to do, but isn't what actually keeps the live UI current — the NAS-side rebuild is.

## 2. Prerequisites

| Where | Needs |
| :--- | :--- |
| Dev PC | Node 18+ (`node -v`), git, cloned repo, remote `origin` pointing at GitHub |
| NAS | A git clone of the same repo + same branch (`main`), Node 20+, the NAS `.env` file already in place, MySQL reachable via `DATABASE_URL` |

Never commit `.env` — it is git-ignored and must already exist on the NAS. The NAS `.env` needs at least `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` (and `PORT` only if you don't want 3000).

## 3. Connecting to the NAS over SSH (one-time setup)

Everything in Part B runs **on the NAS**, and you get there from your dev PC with SSH. Windows 10/11 already has an SSH client — use PowerShell.

Fill these in once (ask your colleague who always deploys — then replace the placeholders everywhere below):

| Placeholder | Meaning | Example |
| :--- | :--- | :--- |
| `<NAS_USER>` | SSH login on the NAS | `admin` |
| `<NAS_HOST>` | NAS hostname or LAN IP | `192.168.1.50` |
| `<NAS_PORT>` | SSH port (default 22; Synology/QNAP often use a custom one) | `22` |
| `<NAS_DIR>` | Folder of the deployed repo on the NAS | `/volume1/web/DTI-Onboarding` |

Save them in your SSH config so you can just type `ssh nas`:

```powershell
# One-time: create/edit C:\Users\<you>\.ssh\config
notepad $HOME\.ssh\config
```

```ssh-config
Host nas
    HostName <NAS_HOST>
    User <NAS_USER>
    Port <NAS_PORT>
```

First connection:

```powershell
ssh nas
# answer "yes" to the first-time host key prompt, then enter the NAS password
# (or: ssh-copy-id equivalent — if your NAS uses key login, add "IdentityFile ~/.ssh/id_rsa" to the config above)
```

If you don't know the values, run these **after** connecting once and write down the answers:

```sh
whoami            # = <NAS_USER>
pwd               # run inside the deployed folder = <NAS_DIR>
git remote -v     # should show the same GitHub repo as your PC
git branch --show-current   # should print: main
node -v           # NAS node version (needs 20+)
```

> This NAS does not have pm2 installed (`pm2: command not found`) — deploys use plain `nohup`, confirmed below.

> From here on, `ssh nas` means "connected to the NAS". Commands in `sh` blocks run on the NAS; `powershell` blocks run on your dev PC.

## 4. Part A — Ship a fix from the dev PC (you)

Run these on your PC, in the repo folder:

```powershell
# 0. Make sure you are up to date
git pull origin main
git status --short   # should be clean before you start

# 1. ... make your code fix, test locally ...

# 2. If you touched anything under src/ (frontend),
#    you MUST rebuild dist/ — otherwise the NAS keeps serving the old UI
npm run build

# 3. Review what changed (expect: your source files + dist/ files)
git status --short

# 4. Commit source + rebuilt frontend together
git add -A
git commit -m "fix: <short description of the fix>"

# 5. Push so the NAS can pull it
git push origin main
```

Rules:

- One fix = one commit. Commit message starts with `fix:` / `feat:` like the existing history.
- Always commit `dist/` together with the `src/` change — never push a frontend fix without the rebuilt `dist/`.
- Never `git add .env`, `node_modules/`, or files under `public/uploads`, `server/uploads` (all git-ignored).

Quick staleness check (did someone forget to rebuild?): the bundled JS hash must change when `src/` changes.

```powershell
Get-ChildItem dist/assets/*.js | Select-Object Name   # note the hash, e.g. index-XXXX.js
```

## 5. Part B — Deploy on the NAS (you or your colleague)

You don't need to sit at the NAS — do it all over SSH from your dev PC.

**Option 1 — one command, whole deploy (recommended):**

```powershell
ssh nas "cd <NAS_DIR> && pkill -f 'node server/server.js'; git pull origin main && (git diff --name-only HEAD@{1} HEAD | grep -qE 'package(-lock)?\.json' && npm install || true) && npm run build && nohup node server/server.js > nohup.out 2>&1 & disown; sleep 2 && curl -s http://localhost:3000/api/health"
# expect at the end: {"status":"ok",...}
```

**Option 2 — step by step in an interactive session** (better the first time, so you see each output — also the colleague-verified sequence):

```powershell
ssh nas
```

```sh
# 0. Go to the deployed copy and check where you are
cd <NAS_DIR>
git status --short        # should be clean — if not, someone edited on the NAS (see Troubleshooting)
git log --oneline -3      # confirm which commit is currently live

# 1. Stop the running app
pkill -f "node server/server.js"

# 2. Pull the fix
git pull origin main

# 3. Install dependencies ONLY if package.json / package-lock.json changed
git diff --name-only HEAD@{1} HEAD | grep -E "package(-lock)?\.json" \
  && npm install

# 3b. Apply pending SQL migrations (manual — no migration runner).
# Example: migrations/001-add-module-completed-criterion.sql
# Check first whether the deploy added files under migrations/, then apply + verify:
# git diff --name-only HEAD@{1} HEAD | grep "^migrations/.*\.sql"
# mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < migrations/001-add-module-completed-criterion.sql
# mysql -h <DB_HOST> -u <DB_USER> -p -e "SHOW COLUMNS FROM PhaseCriterion LIKE 'type'" <DB_NAME>
# For the deletion-audit column repair, apply 010 first if the table is missing,
# then run migrations/011-repair-user-deletion-audit-columns.sql. It preserves
# snapshots and skips renames on databases that already have the correct names.
# Verify relatedRows, relatedCounts, restoredAt, restoredByName in SHOW COLUMNS.
# Session limits: apply migrations/012-add-auth-session-limits.sql BEFORE
# restarting the backend (also required locally on an existing database):
# mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < migrations/012-add-auth-session-limits.sql
# Verify: SHOW TABLES LIKE 'AuthSession';
# Existing sessions require a fresh login after this update. The server enforces
# 30 minutes of inactivity and a fixed 5-hour limit. Only interaction-triggered
# /api/auth/activity requests reset idle time; refreshes and background API calls
# do not. The UI warns 2 minutes before expiry and rechecks on wake/focus.
# Session extension (one 3-hour extension, 8-hour total cap): apply 014 first:
# mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < migrations/014-add-session-extension.sql
# Verify: SHOW COLUMNS FROM `AuthSession` LIKE 'extensionCount';
# Optional single-employee PDF imports: apply migrations/013-add-user-import-drafts.sql
# after 012, before enabling the PDF worker connection:
# mysql -h <DB_HOST> -u <DB_USER> -p <DB_NAME> < migrations/013-add-user-import-drafts.sql
# Verify: SHOW CREATE TABLE UserImportDraft; (InnoDB + owner/session foreign keys).
# See docs/features/PDF-User-Import.md for private worker networking and the
# backend-vs-app Compose service naming difference. PDF import activation is a
# separate, approved deployment step; manual account creation needs no worker.

# Session/file security deployment settings:
# - For HTTPS terminated by a reverse proxy, set COOKIE_SECURE=true in the
#   server environment. Direct HTTP NAS deployments work with it unset.
# - If using Supabase, the onboarding bucket must be private. Public buckets
#   allow direct downloads that bypass the application's ownership checks.
#   Shared training material that uses Supabase public URLs needs a separate
#   public bucket or authenticated download links before changing that setting.
# - Local requirement URLs now require short-lived signed links generated by
#   the portal. Old raw /uploads/requirements/... bookmarks return 403.
# - QA mutation routes are developer-only outside production and return 404
#   in production. Employees cannot use them in any environment.

# 4. Rebuild the frontend (this NAS has vite installed, so this runs here)
npm run build

# 5. Start the app in the background, detached from this SSH session
nohup node server/server.js > nohup.out 2>&1 &

# 6. Health check, still on the NAS
curl -s http://localhost:3000/api/health
# expect: {"status":"ok",...}

exit   # back to your dev PC
```

> Note: this NAS builds `dist/` locally via `npm run build` (vite is installed here) rather than requiring it to be pre-committed from the dev PC. Section 4's dev-PC build step is still fine to do too — it just isn't the thing that actually keeps the NAS's `dist/` up to date; the NAS rebuild in step 4 above is.

- Do **not** edit code or `.env` directly on the NAS — fix it on a dev PC and go through Part A.
- Do **not** delete `dist/` — the server serves the UI from it; without it you get a blank page / 404.

## 6. Verify the deploy

```powershell
# From your dev PC, via the NAS (app listens on 3000 by default):
ssh nas "curl -s http://localhost:3000/api/health"
# expect: {"status":"ok",...}

# Confirm the process is actually running, and check recent logs if something looks wrong:
ssh nas "ps aux | grep 'node server/server.js' | grep -v grep"
ssh nas "tail -n 100 <NAS_DIR>/nohup.out"
```

Then in a browser on the intranet: open `http://<NAS_HOST>:3000` (same host as SSH), **hard-refresh** (`Ctrl+Shift+R`) to bypass cached JS, and re-test the fixed button/page.

## 7. Roll back (bad deploy)

```sh
cd <NAS_DIR>
git log --oneline -5            # find the last good commit hash
git revert <bad-commit-hash>    # creates a safe "undo" commit...
# ...or, to jump back immediately without a new commit:
# git reset --hard <good-commit-hash>

# after revert/reset, ALWAYS finish the rollback the same way as a deploy:
npm run build
pkill -f "node server/server.js"
nohup node server/server.js > nohup.out 2>&1 &
sleep 2 && curl -s http://localhost:3000/api/health
# then hard-refresh the browser (Ctrl+Shift+R)
```

If you used `reset --hard`, tell the team — the next `git pull` on dev PCs may need `git pull --rebase` to line up again. Prefer `git revert` when unsure.

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| :--- | :--- | :--- |
| API works but UI looks unchanged | `dist/` wasn't rebuilt/committed, or browser cached old JS | Re-run Part A step 2–5 on dev PC; hard-refresh browser |
| Blank page / 404 on `/` | `dist/` missing on NAS | `git pull`, confirm `dist/index.html` exists, restart |
| `ECONNREFUSED` / DB errors in NAS logs | MySQL down or wrong `DATABASE_URL` in NAS `.env` | Start MySQL, check NAS `.env` (never committed to git) |
| Uploaded files gone after pull | Uploads live outside git (`public/uploads`, `server/uploads`) | They are git-ignored by design; restore from NAS backup, never `git clean -fdx` blindly |
| `git pull` says "divergent branches" on NAS | Someone edited files directly on the NAS | `git status --short` to find local edits, `git stash` or discard them, pull again — and stop editing on the NAS |
| New API route 404s after deploy (e.g. `GET /api/admin/requirements`) / admin list empty but employee view shows the rows | Old backend process still serving (new routes need a restart — nodemon restarts locally, NAS needs `pkill` + `nohup`) | `pkill -f "node server/server.js"`, start again, `curl -s http://localhost:3000/api/health`; hard-refresh browser |
| Port already in use on restart | Old process still running | Find it (`lsof -i :3000`, or `ps aux \| grep server.js` then `kill <PID>`) and stop it before starting the new one |
| `ssh: connect to host ... Connection refused/timed out` | Wrong host/port, or SSH not enabled on the NAS | Check `<NAS_HOST>`/`<NAS_PORT>` with your colleague; enable SSH in the NAS control panel (Synology: Control Panel → Terminal & SNMP; QNAP: Control Panel → Network & File Services → Telnet/SSH); make sure your PC is on the same LAN/VPN |
| `ssh` asks for a password every time | Expected with password login | Fine for occasional deploys; for convenience, set up key login and add `IdentityFile` to the `Host nas` block |
| App down and `ps aux \| grep server.js` shows nothing | Crashed, or `nohup` process died with the SSH session | Check `tail -n 100 nohup.out` for the error, then restart: `cd <NAS_DIR> && nohup node server/server.js > nohup.out 2>&1 &` |

## 9. Keep it running 24/7

This NAS doesn't have pm2 (confirmed: `pm2: command not found`), so deploys run on plain `nohup`. `nohup ... &` only survives your SSH session ending — it does **not** survive a NAS reboot, and nothing restarts it if the process crashes. Two cron additions cover both:

**1. Auto-start on NAS reboot** — add a `@reboot` cron entry:

```sh
crontab -e
# add this line (adjust <NAS_DIR> to the real path):
@reboot cd <NAS_DIR> && nohup node server/server.js > nohup.out 2>&1 &
```

**2. Auto-restart on crash** — since there's no process manager watching it, use a watchdog cron job that checks the health endpoint and relaunches if it's down:

```sh
crontab -e
# add this line — checks every 5 minutes, restarts if the health check fails:
*/5 * * * * curl -sf http://localhost:3000/api/health > /dev/null || (cd <NAS_DIR> && nohup node server/server.js > nohup.out 2>&1 &)
```

**Verify it survives a reboot:**

```sh
sudo reboot
# wait for the NAS to come back, then from your dev PC:
ssh nas "curl -s http://localhost:3000/api/health"
```

## 10. Cheat sheet (copy-paste)

One-time setup (dev PC PowerShell):

```powershell
notepad $HOME\.ssh\config   # add the "Host nas" block from section 3
ssh nas                     # test: answer "yes" once, enter password
```

Dev PC (ship):

```powershell
git pull origin main
git add -A
git commit -m "fix: <what changed>"
git push origin main
```

NAS (deploy — all from dev PC over SSH):

```powershell
# whole deploy in one line:
ssh nas "cd <NAS_DIR> && pkill -f 'node server/server.js'; git pull origin main && (git diff --name-only HEAD@{1} HEAD | grep -qE 'package(-lock)?\.json' && npm install || true) && npm run build && nohup node server/server.js > nohup.out 2>&1 & disown; sleep 2 && curl -s http://localhost:3000/api/health"

# verify in browser: http://<NAS_HOST>:3000  (Ctrl+Shift+R hard refresh)
```
