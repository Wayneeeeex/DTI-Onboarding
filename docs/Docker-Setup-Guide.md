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
   Open `.env` and fill in any required variables (such as `DATABASE_URL` if you are connecting to a remote Supabase instance, or `JWT_SECRET`).

## 3. Running the Docker Environment

We have a dedicated Docker Compose file for local development: `docker-compose.dev.yml`.

To start the environment, run the following command in the root of the project:

```bash
docker compose -f docker-compose.dev.yml up -d
```

> **Note:** The `-d` flag runs the containers in "detached" mode (in the background) so you can keep using your terminal.

### What is running?

When you run the command above, Docker starts two containers:
1. **Redis (`redis-dev`):** An in-memory database used for rate-limiting our API. It is mapped to port `6379`.
2. **Backend API (`dti-backend`):** A Node.js container running our Express server (`npm run dev:server`). It maps port `3000` from the container to `3000` on your local machine.
   - *Note on volumes:* The container mounts your local directory `.:/app`. This means any changes you make to the backend code in your editor will instantly reflect inside the container, and `nodemon` will automatically restart the server for you!

## 4. Running the Frontend (React / Vite)

Since our Docker Compose file currently handles the Backend API and Redis, you will need to run the Vite frontend development server locally on your host machine.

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

- **Completely wipe the containers and the Redis volume data:**
  ```bash
  docker compose -f docker-compose.dev.yml down -v
  ```

- **Rebuild the backend container (if you change Dockerfile or need a fresh npm install):**
  ```bash
  docker compose -f docker-compose.dev.yml up -d --build
  ```

## 6. Database Migrations (Prisma)

If you pull new code that includes Prisma schema changes, you need to run the migrations. Since Prisma interacts directly with your PostgreSQL database (e.g., Supabase), you can run this command directly from your local terminal:

```bash
npx prisma migrate dev
```
*(Make sure your `.env` is correctly pointing to your development database).*
