# Why It Runs on Your Machine But Not Theirs (The "Works on My Machine" Problem)

When a project runs perfectly on your computer but fails on a teammate's machine, it usually boils down to missing environmental setup. Code is only one part of an application; the environment (databases, environment variables, installed tools) is the other.

Here is a checklist of the most common reasons your DTI11 Onboarding Project won't run on another computer, along with the exact steps the other person needs to take to fix it.

## 1. Missing or Incorrect Environment Variables (`.env`)
The `.env` file is intentionally excluded from Git (via `.gitignore`) because it contains sensitive secrets (like database passwords and JWT secrets). When someone clones your repo, they don't get your `.env` file.

> [!IMPORTANT]
> **The Fix:**
> The other person must create a `.env` file in the root directory. They can do this by copying `.env.example`:
> ```bash
> cp .env.example .env
> ```
> Then, they need to open `.env` and fill in all the required variables (e.g., `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, etc.).

## 2. Docker Containers Aren't Running
Your project relies on background services (likely PostgreSQL for Prisma and Redis for token management), which are configured in `docker-compose.dev.yml`. If they don't have these running, the server will crash trying to connect to databases that don't exist.

> [!WARNING]
> **The Fix:**
> 1. They must have **Docker Desktop** installed and running on their machine.
> 2. They need to start the containers by running:
> ```bash
> docker-compose -f docker-compose.dev.yml up -d
> ```

## 3. Database Exists, But Tables Don't (Prisma Migrations)
Even if their Docker container is running Postgres, the database inside is completely empty. It doesn't have the `User` table or any other tables defined in your `schema.prisma`. 

> [!IMPORTANT]
> **The Fix:**
> They need to apply the database migrations to their local database:
> ```bash
> npm run migrate:dev
> ```
> *Note: If you have seed data configured, they should also run the seed script to populate initial test users.*

## 4. Uninstalled Dependencies & Prisma Client
When someone pulls your code, they only get the `package.json` file, not the massive `node_modules` folder. Furthermore, the Prisma Client (`@prisma/client`) must be specifically generated for their machine's architecture.

> [!NOTE]
> **The Fix:**
> They must run a fresh install:
> ```bash
> npm install
> ```
> *Your `package.json` nicely includes `"postinstall": "prisma generate"`, so this step will automatically generate the Prisma client for them!*

## 5. Starting the Frontend
Since your `docker-compose.dev.yml` file automatically starts both the Redis database AND your Express backend server, you don't need to manually run `npm run dev:server`! 

The backend is already running inside Docker. You only need to start the Vite frontend on your machine.

> [!TIP]
> **The Fix:**
> Just run your frontend command:
> ```bash
> npm run dev
> ```

---

## The Ultimate "First Time Setup" Guide to Give Your Teammate
If you want to give them a copy-paste snippet to get up and running instantly, give them this:

1. **Install Prerequisites**: Make sure you have Node.js and Docker Desktop installed.
2. **Clone & Install Frontend Dependencies**:
   ```bash
   git clone <repo-url>
   cd DTI11OnboardingProject
   npm install
   ```
3. **Setup Environment**:
   ```bash
   cp .env.example .env
   # OPEN .env and fill out your local secrets!
   ```
4. **Start Backend & Databases**:
   ```bash
   docker-compose -f docker-compose.dev.yml up -d
   npm run migrate:dev
   ```
5. **Run the App**:
   ```bash
   npm run dev
   ```
