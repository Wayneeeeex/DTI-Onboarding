# 🛠️ Technology Stack & Deployment Guide

This document outlines the core technologies used in our application and provides a strategic plan for deploying the application to production.

## 1. Core Technologies

### 🐘 PostgreSQL (Database)
**What it is:** PostgreSQL is a powerful, open-source object-relational database system. It uses and extends the SQL language combined with many features that safely store and scale the most complicated data workloads. It enforces strict rules about relationships and data integrity.
**How we use it:** It serves as our primary relational data store for all application data, such as users, profiles, tasks, and other structured entities.

### ⚡ Supabase (Database Hosting / BaaS)
**What it is:** Supabase is an open-source Firebase alternative that provides a fully managed PostgreSQL database, along with features like authentication, real-time subscriptions, and storage.
**How we use it:** We use Supabase primarily as our managed PostgreSQL cloud database provider for our staging and production environments. It provides us with a secure `DATABASE_URL` connection string that our backend uses to interact with the database in the cloud, removing the need for us to manually host and maintain a Postgres server.

### 🗄️ Prisma (Object-Relational Mapper)
**What it is:** Prisma is a next-generation Node.js and TypeScript ORM (Object-Relational Mapper) that helps developers read and write data to the database in an intuitive, safe, and type-safe way.
**How we use it:** We use the Prisma Client (`@prisma/client`) in our Express backend to execute database queries against our PostgreSQL/Supabase database using JavaScript, instead of writing raw SQL strings. We also use Prisma Migrations to track changes to our database schema.

### 🚀 Node.js & Express.js (Backend)
**What it is:** Node.js is a JavaScript runtime built on Chrome's V8 JavaScript engine, allowing us to run JavaScript on the server. Express.js is a minimal and flexible Node.js web application framework.
**How we use it:** This is the core of our "kitchen." Express handles our API endpoints (`/api/...`), runs business logic, processes incoming requests, and handles database communication.

### ⚛️ React & Vite (Frontend)
**What it is:** React is a widely-used JavaScript library for building interactive user interfaces based on components. Vite is a blazing-fast frontend build tool that provides a faster and leaner development experience for modern web projects.
**How we use it:** React powers our Single Page Application (SPA), providing a fast, dynamic user experience. Vite handles our local development server (with hot-module replacement) and bundles our frontend assets for production.

### 🔴 Redis (Caching & Rate Limiting)
**What it is:** Redis is an open-source, in-memory data structure store, used as a database, cache, and message broker. It is extremely fast because it stores data in memory rather than on a disk.
**How we use it:** We use Redis alongside `express-rate-limit` and `rate-limit-redis` to keep track of how many requests users are making. This allows us to implement robust rate limiting across multiple server instances, protecting our API from brute-force attacks and abuse.

## 2. Security & Utilities

- **bcrypt / bcryptjs:** Cryptographic libraries used for securely hashing user passwords before storing them in the database.
- **jsonwebtoken (JWT):** Used for creating secure, stateless authentication tokens. When a user logs in, they receive a JWT to prove their identity on subsequent requests.
- **helmet:** A security middleware that helps protect our Express app by setting various HTTP headers to prevent common web vulnerabilities.
- **zod:** A TypeScript-first schema declaration and validation library. We use it to validate the structure of incoming API requests (e.g., ensuring a user submits a valid email and strong password).
- **cors:** Middleware that allows us to control which domains are allowed to make requests to our API.

---

## 3. Deployment Plan

Since our application is structured as a **Monolith** (Frontend and Backend in the same repository), we will deploy the application code as a single unified service, while offloading the databases to managed cloud providers.

### Phase 1: Database Provisioning (Supabase & Upstash)
1. **Provision PostgreSQL via Supabase:**
   - Create a new project in the Supabase dashboard.
   - Obtain the production connection string (`DATABASE_URL`).
   - Run our database migrations against the Supabase instance using `npx prisma migrate deploy` to set up our tables.
2. **Provision Redis via Upstash (or similar managed Redis):**
   - Create a managed Redis database instance.
   - Obtain the connection URL (`REDIS_URL`) for our rate limiters.

### Phase 2: Application Deployment (Render / Railway / Heroku)
We will host our Express/React monolith on a modern Platform-as-a-Service (PaaS) like **Render** or **Railway**.

1. **Build Process:**
   - The hosting platform will automatically run `npm install`.
   - It will execute `npm run build` to compile our Vite/React frontend into static files (typically output to a `dist/` or `build/` directory).
2. **Environment Variables:**
   - Configure all necessary secrets in the hosting provider's dashboard (e.g., `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, and `NODE_ENV=production`). **Never commit these to version control.**
3. **Server Execution:**
   - The platform will run our production start command (e.g., `node server/server.js`).
   - The Express backend will start up. It will serve both the `/api/*` routes and simultaneously act as a static file server to serve the compiled React application to users.

### Phase 3: Continuous Integration & Deployment (CI/CD)
1. **GitHub Integration:** Connect our GitHub repository to the hosting platform.
2. **Automated Deployments:** Any commits pushed or pull requests merged into the `main` branch will automatically trigger a new deployment pipeline.
3. **Automated Migrations:** Configure a release phase command (e.g., `npx prisma migrate deploy`) to ensure that any new database changes are automatically applied before the new version of the app goes live.
