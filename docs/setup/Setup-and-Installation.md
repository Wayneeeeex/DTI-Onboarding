# 💻 Setup & Installation Guide

Getting a local environment running can sometimes be tricky. Follow these steps carefully, and check the troubleshooting section at the bottom if you get stuck!

## 1. Prerequisites (What you need installed)

Before touching the code, ensure you have these installed on your computer:

| Tool | Minimum Version | How to check | Download |
| :--- | :--- | :--- | :--- |
| **Node.js** | v18+ | `node -v` | [nodejs.org](https://nodejs.org/) |
| **npm** | v9+ (comes with Node) | `npm -v` | Bundled with Node.js |
| **PostgreSQL** | v14+ | `psql --version` | [postgresql.org](https://www.postgresql.org/download/) |
| **Git** | Any recent version | `git --version` | [git-scm.com](https://git-scm.com/) |

### Installing PostgreSQL on Windows
1. Download the Windows installer from the link above.
2. During installation, remember the **password** you set for the `postgres` superuser — you will need it for your `.env` file.
3. Keep the default port as `5432`.
4. After installation, open **pgAdmin** (it installs alongside PostgreSQL) to verify it's running.

### Installing Node.js on Windows
1. Download the **LTS** (Long-Term Support) version from nodejs.org.
2. Run the installer. Check the box for "Automatically install necessary tools" if prompted.
3. Open a new terminal and run `node -v` to verify.

## 2. Get the Code

Open your terminal (PowerShell, Git Bash, or VS Code Terminal) and run:
```bash
git clone <your-repo-url>/DTI11OnboardingProject.git
cd DTI11OnboardingProject
```

**Important:** Follow the [Branching & Git Workflow](./Branching-and-Git-Workflow.md) and checkout the `develop` branch immediately:
```bash
git checkout develop
```

## 3. Install Dependencies

Because we use a monolithic setup, one command installs everything for both the frontend and backend:
```bash
npm install
```

This reads the `package.json` file and downloads all the libraries listed under `dependencies` and `devDependencies` into a folder called `node_modules/`. 

> ⚠️ **Never commit `node_modules/`** — it contains thousands of files and is already listed in our `.gitignore`. Every developer runs `npm install` locally to recreate it.

## 4. Setup the Database

You need a local database to work with. Think of it as your own personal sandbox — nothing you do here affects other developers or production.

### Option A: Using pgAdmin (GUI — Recommended for beginners)
1. Open **pgAdmin** from your Start menu.
2. Connect to your local PostgreSQL server (the password you set during installation).
3. Right-click on **Databases** → **Create** → **Database**.
4. Name it `dti11_dev` and click **Save**.

### Option B: Using the terminal
```bash
psql -U postgres
```
Then run:
```sql
CREATE DATABASE dti11_dev;
\q
```

### Running Migrations (if applicable)
If the project uses database migrations (scripts that create tables and columns automatically), run:
```bash
npm run migrate
```
This ensures your local database has the exact same tables and structure as everyone else on the team.

## 5. Setup Environment Variables

1. Copy the example environment file:
   ```bash
   # On Windows (PowerShell)
   Copy-Item .env.example .env

   # On Mac/Linux
   cp .env.example .env
   ```
2. Open the new `.env` file in your editor and fill in your local PostgreSQL credentials.
3. See the [Environment Variables](./Environment-Variables.md) doc for a detailed explanation of every variable.

## 6. Start the Engine! 🚀

Once your database is created and your `.env` file is ready, run:
```bash
npm run dev
```

Behind the scenes, this single command starts **two** things simultaneously:
1.  The **Backend API** (Express) — usually on `http://localhost:5000`
2.  The **Frontend UI** (React/Vite) — usually on `http://localhost:3000` or `http://localhost:5173`

Open the Frontend UI link in your browser, and you should see the app running!

### How does `npm run dev` start both?
In our `package.json`, we use a tool called `concurrently` that runs two commands at the same time:
```json
{
  "scripts": {
    "dev": "concurrently \"npm run server\" \"npm run client\"",
    "server": "nodemon server.js",
    "client": "cd client && npm run dev"
  }
}
```
*   **`nodemon`** watches `server.js` for changes and automatically restarts the backend when you save a file.
*   The client script starts the React dev server with hot module replacement (HMR), so your browser updates instantly when you change a component.

## 7. Verifying Everything Works

After `npm run dev`, check these:

| Check | How | Expected Result |
| :--- | :--- | :--- |
| Backend is running | Visit `http://localhost:5000/api/health` | `{ "status": "ok" }` |
| Frontend is running | Visit `http://localhost:3000` or `http://localhost:5173` | You see the app UI |
| Database is connected | Check your terminal for errors | No `ECONNREFUSED` errors |

---

## 🛠️ Troubleshooting Common Issues

### "Error: password authentication failed for user"
> **Cause:** Your `.env` file has the wrong PostgreSQL password, or you misspelled the username.
> **Fix:** Open `.env` and double-check your `DATABASE_URL`. The format is:
> `postgres://USERNAME:PASSWORD@localhost:5432/DATABASE_NAME`

### "Port 5000 is already in use"
> **Cause:** You likely have another server running in the background (maybe from a previous session you forgot to close).
> **Fix (Windows):** Open Task Manager → find the Node.js process → End Task. Or run:
> ```bash
> netstat -ano | findstr :5000
> taskkill /PID <PID_NUMBER> /F
> ```

### "CORS error when fetching data"
> **Cause:** Your React code is trying to call the backend using the full URL (e.g., `http://localhost:5000/api/...`) instead of a relative path.
> **Fix:** Use `/api/...` (relative) in your `fetch()` calls. The dev server proxy handles the rest.

### "Module not found" or "Cannot find package"
> **Cause:** You haven't installed dependencies, or someone added a new package and you haven't pulled + installed yet.
> **Fix:**
> ```bash
> git pull origin develop
> npm install
> ```

### "relation 'users' does not exist"
> **Cause:** Your database exists but the tables haven't been created yet.
> **Fix:** Run the migration script: `npm run migrate`
