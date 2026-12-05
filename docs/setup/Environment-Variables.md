# 🔐 Environment Variables (.env)

If you are new to backend development, you might be wondering: **What is a `.env` file and why do we need it?**

## The Concept

An Environment Variable is a dynamic value that affects the way running processes behave. 
In simple terms: It is a file where we keep our **Secrets** and **Computer-Specific Settings**.

### What kind of things go in a `.env` file?

| Category | Examples | Why it's in `.env` |
| :--- | :--- | :--- |
| **Database Credentials** | `DATABASE_URL`, passwords | Every developer has different local MySQL passwords |
| **API Keys** | Stripe, SendGrid, Twilio | These are paid services — leaking keys = surprise bills |
| **Server Config** | `PORT`, `NODE_ENV` | May differ between local, staging, and production |
| **Auth Secrets** | `JWT_SECRET` | Used to sign login tokens — if leaked, attackers can forge logins |

## 🚨 CRITICAL RULE: NEVER COMMIT YOUR `.env` FILE TO GITHUB 🚨

This is the #1 security rule in backend development.

**What happens if you accidentally commit it?**
1. Bots continuously scan every public GitHub commit for secrets.
2. Within minutes, your database password, API keys, or JWT secret can be harvested.
3. Attackers can connect to your database and steal/delete all data, or rack up charges on paid API services.

We have configured `.gitignore` to automatically prevent this, but always double-check before pushing!

**What to do if you accidentally committed a `.env`:**
1. Immediately rotate (change) all passwords and API keys in the file.
2. Remove the file from git history:
   ```bash
   git rm --cached .env
   git commit -m "chore: remove .env from tracking"
   ```
3. Notify the team.

## How to set it up locally

### Step 1: Find the template
You will see a file in the project root called `.env.example`. This file *is* safe to commit because it only contains **dummy placeholder values** (like `password123`). It serves as a template so every developer knows exactly what variables they need.

### Step 2: Create your local copy
```bash
# Windows (PowerShell)
Copy-Item .env.example .env

# Mac/Linux
cp .env.example .env
```

### Step 3: Fill in your real values
Open your new `.env` file in VS Code and replace the placeholders with your actual local credentials.

## Complete Variable Reference

```env
# ═══════════════════════════════════════════════════
# SERVER CONFIGURATION
# ═══════════════════════════════════════════════════

# The port our Express backend server will run on.
# Vite proxies /api and /uploads here, so keep this at 3000 unless you
# also update vite.config.js.
PORT=3000

# Tells the app which environment it is running in.
# Options: "development", "staging", "production"
# In development: shows detailed error messages, enables hot-reloading.
# In production: hides error details, optimizes performance.
NODE_ENV=development

# ═══════════════════════════════════════════════════
# DATABASE
# ═══════════════════════════════════════════════════

# The connection string to your local MySQL database.
# Format: mysql://[username]:[password]@[host]:[port]/[database_name]
#
# Breaking it down:
#   - username: usually "root" or the app user (e.g., "dti_admin")
#   - password: the password you set when installing MySQL
#   - host: "localhost" for local development, or "db" inside Docker
#   - port: 3306 (MySQL default)
#   - database_name: the database you created (e.g., "dti11_dev")
DATABASE_URL="mysql://root:mysecretpassword@localhost:3306/dti11_dev"

# ═══════════════════════════════════════════════════
# AUTHENTICATION
# ═══════════════════════════════════════════════════

# The secret key used to sign and verify JSON Web Tokens (JWTs).
# This can be any long random string in development.
# In production, use a cryptographically secure random string (64+ chars).
# To generate one, run in your terminal:
#   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
JWT_SECRET=super_secret_local_string_do_not_use_in_prod

# How long a login session lasts before the user needs to log in again.
# Examples: "1h" (1 hour), "7d" (7 days), "30m" (30 minutes)
JWT_EXPIRES_IN=7d

# ═══════════════════════════════════════════════════
# THIRD-PARTY SERVICES (Add as needed)
# ═══════════════════════════════════════════════════

# Example: If you integrate an email service like SendGrid
# SENDGRID_API_KEY=SG.xxxxxxxxxxxx

# Example: If you integrate a payment service like Stripe
# STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxx
```

## How Environment Variables Work in Code

In your Express backend, you access these values using `process.env`:

```javascript
// server.js
const PORT = process.env.PORT || 3000;
const dbUrl = process.env.DATABASE_URL;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

The `|| 3000` part is a **fallback** — if `PORT` is not defined in the `.env` file, Node.js will use `3000` as a default. Always provide fallbacks for non-sensitive values.

> ⚠️ **Important:** You need the `dotenv` package installed for `process.env` to read from the `.env` file. Make sure `require('dotenv').config()` (or `import 'dotenv/config'`) is at the very top of your `server.js`.

## Environment-Specific Differences

| Variable | Development | Staging | Production |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | `development` | `staging` | `production` |
| `DATABASE_URL` | Your local MySQL | Shared test DB | Live MySQL (NAS / Docker) |
| `JWT_SECRET` | Any random string | Shared secret | Cryptographically secure (64+ chars) |
| `PORT` | `3000` | Set by hosting | Set by hosting |

## How to get Production Secrets?

When you need to deploy the app to production (on the NAS via Docker, or a Node host):
1. You do **not** upload the `.env` file.
2. Instead, you set these variables in the server or hosting provider's environment configuration (the NAS keeps its own `.env`; Docker Compose can also pass them through).
3. If you need a specific API key for development that isn't working, ask a senior developer on the team to provide it to you securely via Slack or a password manager.

**Never share secrets over email, Discord DMs, or any unencrypted channel.**
