# Why It Runs on Your Machine But Not Theirs (The "Works on My Machine" Problem)

When a project runs perfectly on your computer but fails on a teammate's machine, it usually comes down to missing environment setup. Code is only one part; the environment (databases, variables, installed tools) is the other.

## 1. Missing or Incorrect Environment Variables (`.env`)

The `.env` file is intentionally excluded from Git because it contains secrets (database passwords, JWT secrets). When someone clones the repo, they don't get your `.env`.

> [!IMPORTANT]
> **The Fix:**
> The other person must create a `.env` from the template:
> ```bash
> cp .env.example .env
> ```
> Then fill in the required values, especially the MySQL connection string:
> ```env
> DATABASE_URL="mysql://root:mysecretpassword@localhost:3306/dti11_dev"
> ```
> plus `JWT_SECRET`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and any optional Supabase/SMTP settings.

## 2. Docker Containers Aren't Running

The project depends on **MySQL 8** (and an optional Redis container that the current code does not require). These are defined in `docker-compose.dev.yml`, along with the backend service. If they aren't running, the server can't reach the database.

> [!WARNING]
> **The Fix:**
> 1. Install and start **Docker Desktop**.
> 2. Start the services:
> ```bash
> docker compose -f docker-compose.dev.yml up -d
> ```

## 3. Database Exists, But Tables Don't

Even with the MySQL container running, a fresh database is empty — it has no `User` table yet. `schema.sql` is the source of truth.

> [!IMPORTANT]
> **The Fix:**
> Import the schema into the database:
> ```bash
> mysql -u root -p dti11_dev -e "source schema.sql"
> ```
> For an existing database, apply any pending files in `migrations/` by hand, in order:
> ```bash
> mysql -u root -p dti11_dev -e "source migrations/014-add-session-extension.sql"
> ```
> If you want sample accounts and data, run `npm run seed` afterwards.

## 4. Uninstalled Dependencies

When someone pulls your code, they only get `package.json`, not `node_modules/`.

> [!NOTE]
> **The Fix:**
> ```bash
> npm install
> ```
> The app uses raw SQL through `mysql2`; no ORM client needs to be generated.

## 5. Starting the Frontend

The dev Compose stack starts MySQL, Redis, and the Express backend. You only need to start the Vite frontend yourself.

> [!TIP]
> **The Fix:**
> ```bash
> npm run dev
> ```
> The frontend runs on `http://localhost:5173` and proxies API calls to the backend on `http://localhost:3000`.

---

## The Ultimate "First Time Setup" Guide

1. **Install Prerequisites:** Node.js and Docker Desktop (or a local MySQL 8 server).
2. **Clone & Install Dependencies:**
   ```bash
   git clone <repo-url>
   cd DTI-Onboarding
   npm install
   ```
3. **Setup Environment:**
   ```bash
   cp .env.example .env
   # Open .env and fill in your local secrets
   ```
4. **Start Backend & Databases:**
   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```
5. **Initialize the Schema (fresh database only):**
   ```bash
   mysql -u root -p dti11_dev -e "source schema.sql"
   ```
6. **Run the Frontend:**
   ```bash
   npm run dev
   ```
