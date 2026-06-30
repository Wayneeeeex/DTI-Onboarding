# 🏗️ Architecture Overview: The Big Picture

Welcome to the DTI 11 Onboarding Web Application! If you are new to web development or this specific stack, this document will help you visualize how all the moving parts work together.

## The Restaurant Analogy 🍽️
Think of our application like a restaurant:
*   **React (Frontend)** is the dining room and the waiter. It presents the menu to the user, takes their order, and shows them the food when it arrives.
*   **Express & Node.js (Backend)** is the kitchen. It receives the order from the waiter, decides how to cook it, and enforces the rules (e.g., "we are out of steak").
*   **PostgreSQL (Database)** is the pantry. It's where all the raw ingredients (data) are securely stored. The kitchen grabs what it needs from the pantry to fulfill the order.

## The PERN Stack
We use the **PERN** stack. It is a powerful, proven combination of technologies:
*   **PostgreSQL (P)**: Our database. It uses tables and relationships (like a highly advanced Excel spreadsheet) to store our data safely. Unlike NoSQL databases (MongoDB), PostgreSQL enforces strict rules about what data can go where — this keeps our data consistent and reliable.
*   **Express.js (E)**: The router in our kitchen. It listens for incoming HTTP requests (like `GET` or `POST`) and sends them to the right function to process. Express is lightweight and un-opinionated — it gives us full control over how we structure our routes, middleware, and error handling.
*   **React (R)**: The user interface. It runs in the user's browser, making the app feel fast and interactive without needing to reload the page. React uses a "component" model — think of each piece of UI (a button, a sidebar, a card) as a reusable LEGO brick.
*   **Node.js (N)**: The engine. It allows us to run JavaScript on the server (the kitchen) instead of just in the browser. This means we use **one language (JavaScript)** across the entire application — frontend AND backend.

### Why PERN?
| Advantage | Explanation |
| :--- | :--- |
| **One Language** | JavaScript everywhere — frontend, backend, and even database queries (via ORMs). Less context-switching for developers. |
| **Massive Ecosystem** | npm has over 2 million packages. Almost any problem you encounter already has a library for it. |
| **Battle-tested** | Companies like Netflix, Uber, and PayPal use this stack (or variations of it) at massive scale. |
| **Relational Data** | PostgreSQL handles complex relationships and ensures data integrity, which is essential for an onboarding system with users, tasks, and progress tracking. |

## The Monolithic Approach
We use a **Monolithic** repository. This means our Frontend (React) and Backend (Express) code live in the **exact same folder**. 

**Why did we choose this?**
Instead of having to open two terminal windows, manage two different GitHub repositories, and track two different `package.json` files, we put everything in one place. You can run `npm run dev` at the root of the project, and it will magically start *both* the frontend and the backend for you at the same time!

### Monolith vs. Microservices — When to use which?

| Approach | Best For | Our Project? |
| :--- | :--- | :--- |
| **Monolith** | Small teams (< 10 devs), MVPs, rapid prototyping, tight deadlines | ✅ Yes |
| **Microservices** | Large orgs, independently deployable services, massive scale | ❌ Overkill for us |

Since we are a team of 4 developers building an onboarding tool, a monolith is the right call. We can always break it apart later if the project grows.

## Directory Structure Breakdown

```text
DTI11OnboardingProject/
├── .github/workflows/    # GitHub Actions CI/CD pipelines
├── src/                  # 🟢 ALL React Frontend Code Goes Here
│   ├── components/       # Reusable React UI components (buttons, cards, modals)
│   ├── hooks/            # Custom React hooks (useAuth, useFetch, useForm)
│   ├── assets/           # Static assets: icons, SVGs, fonts
│   ├── App.jsx           # Main React component
│   └── main.jsx          # React entry point
├── lib/                  # Shared utility functions (formatDate, apiClient)
├── public/               # Static files served as-is (favicon, robots.txt)
│   └── pictures/         # Image assets
├── docs/                 # 📖 You are here! Project documentation
├── server.js             # 🚀 Express backend entry point
├── .env                  # 🔐 Environment variables (NOT committed to git)
├── .gitignore            # Files/folders excluded from version control
├── .prettierrc           # Code formatting rules
├── .npmrc                # npm configuration
└── README.md             # Project overview and links to docs
```

### Where does my code go?

| I want to... | Put it in... |
| :--- | :--- |
| Build a new UI component | `src/components/MyComponent.jsx` |
| Create reusable stateful logic | `src/hooks/useMyHook.js` |
| Add a utility function (e.g., date formatting) | `lib/formatDate.js` |
| Add a new API route | Create a route file and import it in `server.js` |
| Add static images | `public/pictures/` |

## Step-by-Step: What happens when you click "Save Profile"?

Here is the full journey of a single user action through all four layers of the PERN stack:

```text
┌──────────────────────────────────────────────────────────────────────────┐
│  BROWSER (React)                                                        │
│                                                                          │
│  1. User types name → clicks "Save"                                     │
│  2. onClick handler calls: fetch('/api/users/profile', { method: POST })│
│  3. Waits for response...                                                │
│  6. Receives JSON → updates state → re-renders UI with ✅               │
└─────────────────────────────┬────────────────────────────────────────────┘
                              │ HTTP POST (JSON body)
                              ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  SERVER (Express + Node.js)                                             │
│                                                                          │
│  3. Express receives POST /api/users/profile                            │
│     → Middleware: parse JSON body, verify JWT token                     │
│     → Router: match to userController.updateProfile()                   │
│  4. Controller validates input, calls database query                    │
│  5. Formats response as JSON → sends back to browser                   │
└─────────────────────────────┬────────────────────────────────────────────┘
                              │ SQL Query
                              ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  DATABASE (PostgreSQL)                                                   │
│                                                                          │
│  4. UPDATE users SET first_name = 'Julio' WHERE id = 'abc-123';         │
│     → Returns: 1 row affected                                           │
└──────────────────────────────────────────────────────────────────────────┘
```

### Understanding Middleware (The Bouncer)
Before any request reaches your controller logic, it passes through **middleware**. Think of middleware as a series of bouncers at a club door — each one checks something different before letting you in:

1. **`express.json()`** — Parses the raw HTTP body into a usable JavaScript object (`req.body`).
2. **`cors()`** — Controls which websites are allowed to talk to our API (security).
3. **`authMiddleware()`** — Checks if the request includes a valid JWT token. If not, it rejects the request with a `401 Unauthorized` before it ever reaches the controller.

```javascript
// Middleware chain in server.js
app.use(cors());                // Bouncer 1: Check origin
app.use(express.json());        // Bouncer 2: Parse body
app.use('/api/users', authMiddleware, userRoutes);  // Bouncer 3: Check JWT
```

## Key Concepts to Understand

### What is REST?
REST (Representational State Transfer) is a set of rules for how our frontend and backend communicate. The key idea is that every "resource" (like a User or a Task) has a URL, and you use HTTP methods to interact with it:

| HTTP Method | What it does | Example |
| :--- | :--- | :--- |
| `GET` | Read / Retrieve data | `GET /api/users` → Get all users |
| `POST` | Create new data | `POST /api/users` → Create a user |
| `PUT` | Update existing data (full replace) | `PUT /api/users/5` → Replace user 5 |
| `PATCH` | Update existing data (partial) | `PATCH /api/users/5` → Update one field |
| `DELETE` | Remove data | `DELETE /api/users/5` → Delete user 5 |

### What is a JWT?
A JSON Web Token is a secure, encoded string that proves a user is logged in. When a user logs in successfully, the backend creates a JWT and sends it to the frontend. The frontend then attaches this token to every subsequent request so the backend knows who is making the request without having to re-check the password every time.

### What is State Management?
In React, "state" is data that can change over time (e.g., the currently logged-in user, a list of tasks, whether a modal is open). We manage state using:
*   **`useState`** — For simple, component-level state (a form input, a toggle).
*   **`useContext`** — For sharing state across many components without "prop drilling" (passing props through 10 levels of components).
*   **Libraries (Zustand, Redux)** — For complex, app-wide state when Context becomes unwieldy.
