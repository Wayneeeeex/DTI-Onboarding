# 🐳 Docker Setup Guide for Local Development

This guide will help new developers on the team get their local development environment running quickly using Docker. We use Docker to ensure everyone has the exact same versions of our dependencies (like Redis and Node.js) without cluttering up their host machines.

## 1. Prerequisites

Before starting, you must have Docker installed and running on your machine:

- **Windows & Mac:** Install [Docker Desktop](https://www.docker.com/products/docker-desktop/).
- **Linux:** Install Docker Engine and Docker Compose via your package manager.

**Important:** Make sure the Docker daemon is actually running in the background. If you are using Docker Desktop, you should see the whale icon in your system tray/menu bar, and it should indicate that Docker is "running".

You can verify your installation by opening a terminal and running:
```bash
docker --version
docker compose version
```

## 2. Initial Project Setup

1. **Clone the repository** (if you haven't already).
2. **Set up your environment variables:**
   Docker needs your `.env` file to pass configuration into the containers.
   ```bash
   # Copy the example env file to create your own local .env
   cp .env.example .env
   ```
    Open `.env` and fill in the MySQL `DATABASE_URL` and required JWT secrets.
    Supabase storage and SMTP settings are separate optional services.

## 3. Running the Docker Environment

We have a dedicated Docker Compose file for local development: `docker-compose.dev.yml`.

To start the environment, run the following command in the root of the project:

```bash
docker compose -f docker-compose.dev.yml up -d
```

> **Note:** The `-d` flag runs the containers in "detached" mode (in the background) so you can keep using your terminal.

### What is running?

The development Compose file defines three containers:
1. **MySQL (`mysql-dev`):** The application database, mapped to port `3306`, with persistent volume data.
2. **Redis (`redis-dev`):** A retained development service on port `6379`; current refresh tokens use MySQL and auth rate limits use in-memory storage, not Redis.
3. **Backend API (`dti-backend`):** A Node.js container running our Express server (`npm run dev:server`). It maps port `3000` from the container to `3000` on your local machine.
   - *Note on volumes:* The container mounts your local directory `.:/app`. This means any changes you make to the backend code in your editor will instantly reflect inside the container, and `nodemon` will automatically restart the server for you!

## 4. Running the Frontend (React / Vite)

The development Compose file handles the database and backend services; run the Vite frontend development server locally on your host machine.

Open a new terminal window, ensure you have Node.js installed, and run:

```bash
# Install frontend dependencies (only needed the first time or when package.json changes)
npm install

# Start the Vite development server
npm run dev
```

Your React frontend will now be available (usually at `http://localhost:5173`) and will talk to the Dockerized backend API running on `http://localhost:3000`.

## 5. Useful Docker Commands

Here are some common commands you might need during development:

- **View logs for the backend container (helpful for debugging):**
  ```bash
  docker logs -f dti-backend
  ```

- **Stop the containers (without deleting their data):**
  ```bash
  docker compose -f docker-compose.dev.yml stop
  ```

- **Stop and remove the containers (and their networks):**
  ```bash
  docker compose -f docker-compose.dev.yml down
  ```

- **Destructive: remove the containers and ALL Compose-managed volume data, including MySQL. Use only for disposable development data, never to update the OCR feature:**
  ```bash
  docker compose -f docker-compose.dev.yml down -v
  ```

- **Rebuild the backend container (if you change Dockerfile or need a fresh npm install):**
  ```bash
  docker compose -f docker-compose.dev.yml up -d --build
  ```

## 6. Database migrations (MySQL)

The application uses raw SQL through `mysql2`, not Prisma migrations or PostgreSQL.
`schema.sql` is the source of truth; existing databases need the relevant manual
files under `migrations/`. Do not rerun the whole schema against an existing database.

PDF imports require `012-add-auth-session-limits.sql` followed by
`013-add-user-import-drafts.sql`. Apply each only to the intended application
database before enabling imports. For a local MySQL client, for example:

```sh
mysql -h 127.0.0.1 -u root -p dti11_dev < migrations/013-add-user-import-drafts.sql
```

If the database is not `dti11_dev`, use the database from the backend's actual
`DATABASE_URL`. The new table stores preview ownership/confirmation metadata,
not PDF contents or extracted text.

## 7. Optional local PDF/OCR worker

The PDF import feature uses a separate opt-in worker, not HeRO AI. Its Docker
image contains Poppler and Tesseract, with no database credentials or published
host port. It is not started by the existing development commands.

Build without changing running services:

```sh
docker compose -f docker-compose.dev.yml -f docker-compose.ocr.yml config --quiet
docker compose -f docker-compose.dev.yml -f docker-compose.ocr.yml build pdf-ocr
```

Activation and backend integration require approval. The portal's PDF import
window reports scanning unavailable until the migration, worker, and backend
connection are ready. See [Single-employee PDF account creation](../features/PDF-User-Import.md#part-2-local-pdfocr-worker)
for the internal protocol, limits, cleanup, configuration, and NAS differences.
