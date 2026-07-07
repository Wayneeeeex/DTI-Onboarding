# Project Status & Roadmap: DTI Onboarding System

This document provides a high-level overview of exactly what has been completed in the project so far, and the expected roadmap for what we still need to build to finish the entire onboarding system.

---

## ✅ What We Have Done So Far

### 1. Architecture & Infrastructure
- **PERN Monolith Setup:** We established a highly robust architecture using a Node/Express backend seamlessly integrated with a React/Vite frontend.
- **Containerization:** We set up `docker-compose.dev.yml` to run the backend and a Redis cache locally, ensuring a stable and reproducible dev environment.
- **Database Connection:** We successfully connected Prisma ORM to a remote Supabase PostgreSQL database using their secure connection pooler (IPv4 compatible).
- **Clean Codebase:** We migrated the frontend to an industry-standard **Feature-Driven Architecture** (organizing files into `src/app/`, `src/components/ui`, etc.) to guarantee long-term readability.

### 2. Security & Authentication
- **Hybrid Auth System:** We built a highly secure authentication pipeline using short-lived Access Tokens (15m) and long-lived Refresh Tokens (7d).
- **Redis Token Revocation:** Refresh tokens are securely tracked in Redis. When a user logs out, their token is immediately blacklisted, preventing session hijacking.
- **Rate Limiting:** We implemented an Express middleware using Redis to block IP addresses that attempt to spam the login endpoints (e.g., locking out after 5 failed attempts).
- **Vite Proxy:** We configured the frontend to securely proxy `/api` requests to the backend, completely eliminating CORS headaches during development.

### 3. Frontend UI Foundations
- **Login View:** Built a beautiful, responsive login screen with smooth transitions and error handling (which successfully talks to the backend).
- **Dashboard Shells:** Established the structural components (`Sidebar`, `TopNav`) and empty views for the `DashboardPage`, `ProfilePage`, and `SettingsPage`.

---

## 🚀 Expected Roadmap (What's Next?)

### Phase 1: The Mentorship System (Currently Planning)
- **Database Update:** Modify the Prisma schema to allow a `User` to be assigned to another `User` (a mentor).
- **Admin Controls:** Build API endpoints for Admins to assign or re-assign mentors to new employees.
- **UI:** Display the mentor's contact information on the employee's dashboard.

### Phase 2: Onboarding Modules & Progress Tracking
- **Module Engine:** Build the backend logic that serves the available onboarding modules (`OnboardingModule` table) to the user.
- **Progress State:** Implement the logic that updates the `UserModuleProgress` table (marking modules as "in-progress" or "completed").
- **Gating Logic:** Ensure modules are completed in a sequential `order` (you cannot start Module 2 until Module 1 is `complete`).

### Phase 3: The Admin Dashboard
- **Employee Management:** Allow admins to see a list of all employees and view their real-time onboarding progress percentages.
- **Module Management:** Allow admins to create, edit, or archive onboarding modules directly from the UI.

### Phase 4: AI Assistant Integration
- **LLM Integration:** Connect the backend `/api/assistant/chat` route to an LLM provider (like Gemini or OpenAI).
- **RAG (Retrieval-Augmented Generation):** Provide the AI with DTI HR documents so it can accurately answer employee questions like "How do I file for leave?" directly in the app.

### Phase 5: Final Polish & Deployment
- **UI Enhancements:** Finish wiring up the Dark Mode toggle, notifications, and micro-animations.
- **Production Deployment:** Prepare the Docker container for deployment to AWS/Render, and ensure all production environment variables are secure.
