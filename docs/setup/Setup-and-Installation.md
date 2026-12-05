# 💻 Setup & Installation Guide

Getting a local environment running can sometimes be tricky. Follow these steps carefully, and check the troubleshooting section at the bottom if you get stuck.

## 1. Prerequisites (What you need installed)

| Tool | Minimum Version | How to check | Download |
| :--- | :--- | :--- | :--- |
| **Node.js** | v18+ | `node -v` | [nodejs.org](https://nodejs.org/) |
| **npm** | v9+ (comes with Node) | `npm -v` | Bundled with Node.js |
| **MySQL** | v8+ (or Docker Desktop) | `mysql --version` | [dev.mysql.com](https://dev.mysql.com/downloads/installer/) |
| **Git** | Any recent version | `git --version` | [git-scm.com](https://git-scm.com/) |

### Installing MySQL on Windows
1. Download the MySQL Installer from the link above.
2. Install **MySQL Server** (and optionally **MySQL Workbench** for a GUI).
3. Remember the **root password** you set during installation — you will need it for your `.env` file.
4. Keep the default port `3306`.

> Alternatively, skip the local install and use Docker: `docker compose -f docker-compose.dev.yml up -d db`. The dev Compose file starts MySQL 8 with database `dti11_dev`, user `root`, and password `mysecretpassword`.

### Installing Node.js on Windows
1. Download the **LTS** (Long-Term Support) version from nodejs.org.
2. Run the installer. Check the box for "Automatically install necessary tools" if prompted.
3. Open a new terminal and run `node -v` to verify.

## 2. Get the Code

```bash
git clone <your-repo-url>/DTI-Onboarding.git
cd DTI-Onboarding
git checkout main
```

## 3. Install Dependencies

Because we use a monolithic setup, one command installs everything for both the frontend and backend:

```bash
npm install
```

This reads `package.json` and downloads all libraries into `node_modules/`.

> ⚠️ **Never commit `node_modules/`** — it is already listed in `.gitignore`.

## 4. Setup the Database

You need a local MySQL database to work with.

### Option A: Docker (recommended)
```bash
docker compose -f docker-compose.dev.yml up -d db
```
This creates `dti11_dev` automatically.

### Option B: Local MySQL
Open a terminal and connect:
```bash
mysql -u root -p
```
Then create the database:
```sql
CREATE DATABASE dti11_dev;
\q
```

### Create the Tables
For a fresh database, import the authoritative schema (`schema.sql`):
```bash
mysql -u root -p dti11_dev -e "source schema.sql"
```

### Applying Later Changes
There is **no migration runner**. New SQL changes live in `migrations/` and are applied by hand, in order, before restarting the backend:
```bash
mysql -u root -p dti11_dev -e "source migrations/014-add-session-extension.sql"
```

Optionally, load sample accounts and data:
```bash
npm run seed
```

## 5. Setup Environment Variables

1. Copy the example environment file:
   ```powershell
   # Windows (PowerShell)
   Copy-Item .env.example .env

   # Mac/Linux
   cp .env.example .env
   ```
2. Open `.env` and fill in your local MySQL credentials, for example:
   ```env
   DATABASE_URL="mysql://root:mysecretpassword@localhost:3306/dti11_dev"
   ```
3. See [Environment Variables](./Environment-Variables.md) for every variable.

## 6. Start the Engine! 🚀

The frontend and backend run as two processes. Use two terminals:

```bash
# Terminal 1 - Express API with nodemon (http://localhost:3000)
npm run dev:server

# Terminal 2 - Vite frontend (http://localhost:5173)
npm run dev
```

Vite proxies `/api` and `/uploads` to the backend on port 3000.

## 7. Verifying Everything Works

| Check | How | Expected Result |
| :--- | :--- | :--- |
| Backend is running | Visit `http://localhost:3000/api/health` | `{ "status": "ok" }` |
| Frontend is running | Visit `http://localhost:5173` | You see the app UI |
| Database is connected | Check the backend terminal for errors | No `ECONNREFUSED` / access-denied errors |

---

## 🛠️ Troubleshooting Common Issues

### "Access denied for user" / "password authentication failed"
> **Cause:** Your `.env` has the wrong MySQL username or password.
> **Fix:** Check `DATABASE_URL`. The format is:
> `mysql://USERNAME:PASSWORD@localhost:3306/DATABASE_NAME`

### "Port 3000 is already in use"
> **Cause:** Another server (or a previous session) is still running.
> **Fix (Windows):**
> ```powershell
> netstat -ano | findstr :3000
> taskkill /PID <PID_NUMBER> /F
> ```

### "CORS error when fetching data"
> **Cause:** The frontend is calling the backend with a full URL instead of a relative path.
> **Fix:** Use `/api/...` in `fetch()` calls; the Vite proxy handles the rest.

### "Module not found" or "Cannot find package"
> **Cause:** Dependencies are missing or out of date.
> **Fix:**
> ```bash
> git pull origin main
> npm install
> ```

### Table 'dti11_dev.User' doesn't exist
> **Cause:** The database exists but the tables were never created.
> **Fix:** Import the schema:
> ```bash
> mysql -u root -p dti11_dev -e "source schema.sql"
> ```
