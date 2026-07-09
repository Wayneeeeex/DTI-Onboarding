# 🎨 Coding Standards & Conventions

To keep our codebase clean, readable, and easy for everyone to work on, we adhere to strict coding standards. When writing code, imagine the person who has to read it next is a serial killer who knows where you live! Make it readable.

## Project-Wide Setup

### Prettier (Auto-Formatting)
We use **Prettier** to enforce consistent code formatting. This means arguments about tabs vs. spaces are settled automatically.

**Setup in VS Code:**
1. Install the **Prettier - Code formatter** extension.
2. Open VS Code Settings (`Ctrl + ,`).
3. Search for "Default Formatter" and set it to **Prettier**.
4. Search for "Format On Save" and **check the box** ✅.

Now every time you save a file, it will automatically format to match the team's style. Our rules are defined in the `.prettierrc` file at the project root.

### ESLint (Code Quality)
While Prettier handles *formatting*, **ESLint** handles *code quality* — it catches bugs, unused variables, and bad patterns before they make it into a PR.

**Common ESLint warnings and what they mean:**

| Warning | What it means | Fix |
| :--- | :--- | :--- |
| `no-unused-vars` | You declared a variable but never used it | Remove it or use it |
| `no-console` | `console.log()` left in production code | Remove it or use a proper logger |
| `react/prop-types` | A component prop isn't type-checked | Add PropTypes or use TypeScript |
| `eqeqeq` | You used `==` instead of `===` | Always use strict equality `===` |

---

## React (Frontend) Conventions

### 1. Functional Components & Hooks Only
We do **not** use older Class-based components. Everything should be a functional component using Hooks.
```jsx
// ❌ BAD — Class Component (outdated pattern)
class UserProfile extends React.Component {
  constructor(props) {
    super(props);
    this.state = { user: null };
  }
  render() {
    return <div>{this.state.user?.name}</div>;
  }
}

// ✅ GOOD — Functional Component with Hooks
const UserProfile = () => {
  const [user, setUser] = useState(null);
  return <div>{user?.name}</div>;
};
```

### 2. File & Folder Naming

| Type | Naming Convention | Example |
| :--- | :--- | :--- |
| React Components | `PascalCase.jsx` | `UserProfile.jsx`, `TaskCard.jsx` |
| Custom Hooks | `camelCase` starting with `use` | `useAuth.js`, `useFetch.js` |
| Utility Functions | `camelCase` or `kebab-case` | `formatDate.js`, `api-client.js` |
| CSS/Style Files | Match the component name | `UserProfile.css`, `TaskCard.module.css` |
| Test Files | Append `.test` | `UserProfile.test.jsx` |

### 3. Component Structure
Organize your component file in this consistent order:
```jsx
// 1. Imports (React, then libraries, then local files)
import { useState, useEffect } from 'react';
import axios from 'axios';
import { formatDate } from '../lib/formatDate';
import './TaskCard.css';

// 2. Component Definition
const TaskCard = ({ task, onComplete }) => {
  // 3. Hooks (state, effects, custom hooks)
  const [isExpanded, setIsExpanded] = useState(false);

  // 4. Event Handlers
  const handleClick = () => {
    setIsExpanded(!isExpanded);
  };

  const handleComplete = async () => {
    await onComplete(task.id);
  };

  // 5. Render
  return (
    <div className="task-card" onClick={handleClick}>
      <h3>{task.title}</h3>
      {isExpanded && (
        <div className="task-details">
          <p>{task.description}</p>
          <span>Due: {formatDate(task.due_date)}</span>
          <button onClick={handleComplete}>Mark Complete</button>
        </div>
      )}
    </div>
  );
};

// 6. Export
export default TaskCard;
```

### 4. Destructure Props
It makes it immediately obvious what data a component needs.
```jsx
// ❌ BAD — Opaque; what does this component actually need?
const UserCard = (props) => {
  return <div>{props.user.name} — {props.user.email}</div>;
};

// ✅ GOOD — Crystal clear at a glance
const UserCard = ({ user }) => {
  return <div>{user.name} — {user.email}</div>;
};
```

### 5. Keep Components Small
If a component file is longer than **~150 lines**, it's doing too much. Break it into smaller sub-components. A good rule of thumb: each component should do **one thing well**.

### 6. Avoid Inline Styles
```jsx
// ❌ BAD — Hard to maintain, can't reuse
<div style={{ color: 'red', fontSize: '14px', padding: '10px' }}>Error!</div>

// ✅ GOOD — Use CSS classes
<div className="error-message">Error!</div>
```

---

## Express (Backend) Conventions

### 1. The Route → Controller → Model Pattern
Never put massive database queries directly inside your route files. Separate concerns into layers:

```text
Route (receives request) → Controller (business logic) → Model/Query (database)
```

**`/routes/userRoutes.js` — Keep it clean, just route definitions**
```javascript
import express from 'express';
import { getAllUsers, getUserById, updateUser } from '../controllers/userController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authMiddleware, getAllUsers);
router.get('/:id', authMiddleware, getUserById);
router.put('/:id', authMiddleware, updateUser);

export default router;
```

**`/controllers/userController.js` — The actual logic**
```javascript
import pool from '../lib/db.js';

export const getAllUsers = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, email, first_name, last_name, role FROM users'
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('getAllUsers error:', error);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch users.' }
    });
  }
};

export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT id, email, first_name, last_name, role FROM users WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'User not found.' }
      });
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error('getUserById error:', error);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch user.' }
    });
  }
};
```

### 2. Async/Await over .then()
Always use `async/await` for database calls and wrap them in a `try/catch` block.

```javascript
// ❌ BAD — Callback hell / .then() chaining
db.query('SELECT * FROM users')
  .then(result => {
    res.json(result.rows);
  })
  .catch(err => {
    res.status(500).json({ error: err.message });
  });

// ✅ GOOD — Clean, readable, debuggable
try {
  const result = await db.query('SELECT * FROM users');
  res.json({ success: true, data: result.rows });
} catch (error) {
  console.error(error);
  res.status(500).json({ success: false, error: { message: 'Server Error' } });
}
```

### 3. Input Validation
**Never trust data from the client.** Always validate inputs on the backend, even if the frontend already validates them (frontend validation can be bypassed).

```javascript
export const createUser = async (req, res) => {
  const { email, password, first_name } = req.body;

  // Validate required fields
  if (!email || !password || !first_name) {
    return res.status(400).json({
      success: false,
      error: { code: 'MISSING_FIELDS', message: 'Email, password, and first name are required.' }
    });
  }

  // Validate email format
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_EMAIL', message: 'Please provide a valid email address.' }
    });
  }

  // ... proceed with creating the user
};
```

---

## General Rules for Everyone

### Variable Naming
```javascript
// ❌ BAD — What is this? Nobody knows.
const arr = getData();
const x = arr.filter(i => i.s === 'active');

// ✅ GOOD — Self-documenting code
const allUsers = await fetchUsers();
const activeUsers = allUsers.filter(user => user.status === 'active');
```

### Comments: The Why, Not the What
```javascript
// ❌ BAD — We can already see that from the code
// Loop through users and filter active ones
const activeUsers = users.filter(user => user.status === 'active');

// ✅ GOOD — Explains the business reason
// Only show active users because deactivated accounts
// should not appear in the trainee dashboard per PM requirement
const activeUsers = users.filter(user => user.status === 'active');
```

### Import Order
Keep imports organized in this order, separated by blank lines:
```javascript
// 1. Node.js built-in modules
import path from 'path';
import fs from 'fs';

// 2. Third-party packages
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';

// 3. Local modules (your own code)
import { authMiddleware } from './middleware/auth.js';
import userRoutes from './routes/userRoutes.js';
import pool from './lib/db.js';
```

### No Magic Numbers
```javascript
// ❌ BAD — What does 10 mean here?
const hash = await bcrypt.hash(password, 10);

// ✅ GOOD — Name it
const SALT_ROUNDS = 10;
const hash = await bcrypt.hash(password, SALT_ROUNDS);
```

### Error Messages Should Be Helpful
```javascript
// ❌ BAD — The user has no idea what went wrong
res.status(400).json({ error: 'Bad request' });

// ✅ GOOD — Actionable and specific
res.status(400).json({
  success: false,
  error: {
    code: 'PASSWORD_TOO_SHORT',
    message: 'Password must be at least 8 characters long.'
  }
});
```
