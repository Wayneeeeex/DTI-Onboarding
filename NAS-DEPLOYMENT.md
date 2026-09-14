# NAS Deployment Runbook — DTI Onboarding

> How to ship a fix from a dev PC to the NAS, and how to update / roll back the NAS.
> Keep this file next to the code so anyone (even without the usual deploy person) can follow it.

## 1. How deployment on the NAS works

- The NAS runs **one process**: `node server/server.js` (default port **3000**).
- That Express server serves **both** the API (`/api/...`) **and** the frontend from the pre-built `dist/` folder (see `server/server.js`: `express.static(.../dist)` + SPA fallback).
- `dist/` is **committed to git** (`.gitignore` has `/dist` commented out — on purpose, "committed for NAS deployment").
- Consequence: **backend fixes** (`server/...`) go live with just `git pull + restart`, but **frontend fixes** (`src/...`) only go live if someone runs `npm run build` and commits the rebuilt `dist/` **before pushing**.

## 2. Prerequisites

| Where | Needs |
| :--- | :--- |
| Dev PC | Node 18+ (`node -v`), git, cloned repo, remote `origin` pointing at GitHub |
| NAS | A git clone of the same repo + same branch (`main`), Node 20+, the NAS `.env` file already in place, MySQL reachable via `DATABASE_URL` |

Never commit `.env` — it is git-ignored and must already exist on the NAS. The NAS `.env` needs at least `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET` (and `PORT` only if you don't want 3000).

## 3. Part A — Ship a fix from the dev PC (you)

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

## 4. Part B — Deploy on the NAS (your colleague)

On the NAS, in the deployed repo folder:

```sh
# 0. Go to the deployed copy and check where you are
cd /path/to/DTI-Onboarding   # <-- replace with the real NAS path
git status --short
git log --oneline -3

# 1. Pull the fix
git pull origin main

# 2. Install dependencies ONLY if package.json / package-lock.json changed
git diff --name-only HEAD@{1} HEAD | grep -E "package(-lock)?\.json" \
  && npm install

# 3. Restart the app (use whichever method this NAS uses — pick ONE)
# Option 1: pm2 (if configured)
pm2 restart dti-onboarding
# Option 2: manual
#   stop the old process (Ctrl+C or kill <PID>), then:
node server/server.js
```

What NOT to do on the NAS:

- Do **not** run `npm run build` on the NAS — the prebuilt `dist/` comes via `git pull` (the NAS needs no vite).
- Do **not** edit code or `.env` directly on the NAS — fix it on a dev PC and go through Part A.
- Do **not** delete `dist/` — the server serves the UI from it; without it you get a blank page / 404.

## 5. Verify the deploy

```sh
curl http://localhost:3000/api/health
# expect: {"status":"ok",...}
```

Then in a browser on the intranet: open `http://<NAS-IP>:3000`, **hard-refresh** (`Ctrl+Shift+R`) to bypass cached JS, and re-test the fixed button/page.

## 6. Roll back (bad deploy)

```sh
cd /path/to/DTI-Onboarding
git log --oneline -5            # find the last good commit hash
git revert <bad-commit-hash>    # creates a safe "undo" commit...
# ...or, to jump back immediately without a new commit:
# git reset --hard <good-commit-hash>
# restart the app (same restart command as step 4, Part B)
```

If you used `reset --hard`, tell the team — the next `git pull` on dev PCs may need `git pull --rebase` to line up again. Prefer `git revert` when unsure.

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
| :--- | :--- | :--- |
| API works but UI looks unchanged | `dist/` wasn't rebuilt/committed, or browser cached old JS | Re-run Part A step 2–5 on dev PC; hard-refresh browser |
| Blank page / 404 on `/` | `dist/` missing on NAS | `git pull`, confirm `dist/index.html` exists, restart |
| `ECONNREFUSED` / DB errors in NAS logs | MySQL down or wrong `DATABASE_URL` in NAS `.env` | Start MySQL, check NAS `.env` (never committed to git) |
| Uploaded files gone after pull | Uploads live outside git (`public/uploads`, `server/uploads`) | They are git-ignored by design; restore from NAS backup, never `git clean -fdx` blindly |
| `git pull` says "divergent branches" on NAS | Someone edited files directly on the NAS | `git status --short` to find local edits, `git stash` or discard them, pull again — and stop editing on the NAS |
| Port already in use on restart | Old process still running | Find it (`lsof -i :3000` / Task Manager on Windows NAS) and stop it before starting the new one |

## 8. Cheat sheet (copy-paste)

Dev PC (ship):

```powershell
git pull origin main
npm run build          # required when src/ changed
git add -A
git commit -m "fix: <what changed>"
git push origin main
```

NAS (deploy):

```sh
cd /path/to/DTI-Onboarding
git pull origin main
npm install            # only if package.json changed
pm2 restart dti-onboarding   # or: restart node server/server.js
curl http://localhost:3000/api/health
```
