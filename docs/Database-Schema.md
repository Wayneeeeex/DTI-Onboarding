# 🗄️ Database Schema & Relational Concepts

If you are coming from a MongoDB (MERN) background, PostgreSQL (PERN) requires a shift in thinking. This document explains the fundamentals and our specific schema design.

## NoSQL vs. Relational (SQL)

| Feature | MongoDB (NoSQL) | PostgreSQL (SQL) |
| :--- | :--- | :--- |
| **Data shape** | Flexible JSON documents (can vary per record) | Strict tables with defined columns and data types |
| **Relationships** | Embedded sub-documents or manual references | Foreign keys enforced by the database |
| **Schema changes** | Just add a field whenever | Requires a migration to alter the table |
| **Best for** | Rapid prototyping, unstructured data | Data integrity, complex relationships, transactions |

**Why PostgreSQL for this project?**
An onboarding system has clear entities (Users, Tasks, Progress) with well-defined relationships. We want the database to **guarantee** that a task can't be assigned to a non-existent user. PostgreSQL enforces these rules at the database level, so bugs in our code can't corrupt our data.

## Core SQL Concepts You Need to Know

### Primary Key
A column (usually `id`) that uniquely identifies every row in a table. No two rows can share the same primary key. We use **UUIDs** instead of auto-incrementing numbers — they're harder to guess and safer to expose in URLs.

### Foreign Key
A column that references the primary key of *another* table. It creates a link between two tables. PostgreSQL will reject any insert that references a non-existent foreign key (this is called **referential integrity**).

### Data Types We Use

| PostgreSQL Type | What it stores | Example |
| :--- | :--- | :--- |
| `UUID` | Universally unique identifier | `a3bb189e-8bf9-3888-9912-ace4e6543002` |
| `VARCHAR(255)` | Text with a max length | `"julio@example.com"` |
| `TEXT` | Unlimited-length text | Long descriptions, notes |
| `INTEGER` | Whole numbers | `5`, `100`, `0` |
| `BOOLEAN` | True or false | `true`, `false` |
| `TIMESTAMP` | Date and time | `2026-06-30 09:00:00` |
| `ENUM` | One value from a defined set | `'admin'`, `'trainee'` |

## The Schema: How Our Tables Fit Together

```text
┌──────────────────────┐       ┌──────────────────────┐
│        users         │       │   onboarding_tasks   │
├──────────────────────┤       ├──────────────────────┤
│ id (PK, UUID)        │       │ id (PK, UUID)        │
│ email (UNIQUE)       │       │ title (VARCHAR)      │
│ password_hash        │       │ description (TEXT)   │
│ first_name           │       │ estimated_hours (INT)│
│ last_name            │       │ category (VARCHAR)   │
│ role (ENUM)          │       │ created_at           │
│ created_at           │       │ updated_at           │
│ updated_at           │       └──────────┬───────────┘
└──────────┬───────────┘                  │
           │                              │
           │     ┌────────────────────┐   │
           │     │    user_tasks      │   │
           │     │  (Join Table)      │   │
           │     ├────────────────────┤   │
           └────►│ user_id (FK)       │◄──┘
                 │ task_id (FK)       │
                 │ status (ENUM)      │
                 │ started_at         │
                 │ completed_at       │
                 └────────────────────┘
```

### 1. `users` Table

The central entity for anyone logging into the app.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY | Auto-generated |
| `email` | VARCHAR(255) | UNIQUE, NOT NULL | Used for login |
| `password_hash` | VARCHAR(255) | NOT NULL | **Never store plain text!** Always hashed via `bcrypt` |
| `first_name` | VARCHAR(100) | NOT NULL | |
| `last_name` | VARCHAR(100) | NOT NULL | |
| `role` | ENUM | NOT NULL, DEFAULT 'trainee' | `'admin'` or `'trainee'` |
| `created_at` | TIMESTAMP | DEFAULT NOW() | Set automatically on insert |
| `updated_at` | TIMESTAMP | DEFAULT NOW() | Updated via trigger or app logic |

**SQL to create this table:**
```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'trainee',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

### 2. `onboarding_tasks` Table

A master list of tasks that exist regardless of who is doing them.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PRIMARY KEY | Auto-generated |
| `title` | VARCHAR(255) | NOT NULL | e.g., "Setup Local Environment" |
| `description` | TEXT | | Detailed instructions |
| `estimated_hours` | INTEGER | | How long it should take |
| `category` | VARCHAR(100) | | e.g., "Setup", "Training", "Compliance" |
| `created_at` | TIMESTAMP | DEFAULT NOW() | |
| `updated_at` | TIMESTAMP | DEFAULT NOW() | |

### 3. `user_tasks` Table (The Join Table)

This is the most important concept to understand. Because one User can have **many** Tasks, and one Task can belong to **many** Users, we have a **Many-to-Many** relationship. We resolve this by creating a third "bridge" table.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `user_id` | UUID | FOREIGN KEY → `users.id` | Which user |
| `task_id` | UUID | FOREIGN KEY → `onboarding_tasks.id` | Which task |
| `status` | VARCHAR(20) | DEFAULT 'pending' | `'pending'`, `'in_progress'`, `'completed'` |
| `started_at` | TIMESTAMP | NULLABLE | When the user began the task |
| `completed_at` | TIMESTAMP | NULLABLE | When the user finished |

**SQL to create this table with foreign keys:**
```sql
CREATE TABLE user_tasks (
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  task_id UUID REFERENCES onboarding_tasks(id) ON DELETE CASCADE,
  status VARCHAR(20) DEFAULT 'pending',
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  PRIMARY KEY (user_id, task_id)  -- Composite key prevents duplicates
);
```

> The `ON DELETE CASCADE` clause means: if a User is deleted, all their task progress records are automatically removed. This prevents orphaned rows.

## Common Queries You'll Write

### Get all tasks for a specific user (with task details)
```sql
SELECT t.title, t.description, ut.status, ut.completed_at
FROM user_tasks ut
JOIN onboarding_tasks t ON ut.task_id = t.id
WHERE ut.user_id = 'abc-123';
```

### Count how many tasks a user has completed
```sql
SELECT COUNT(*)
FROM user_tasks
WHERE user_id = 'abc-123' AND status = 'completed';
```

### Mark a task as completed
```sql
UPDATE user_tasks
SET status = 'completed', completed_at = NOW()
WHERE user_id = 'abc-123' AND task_id = 'def-456';
```

### Get all users who haven't completed a specific task
```sql
SELECT u.first_name, u.email, ut.status
FROM users u
JOIN user_tasks ut ON u.id = ut.user_id
WHERE ut.task_id = 'def-456' AND ut.status != 'completed';
```

## Best Practices for the Database

1. **Never use `SELECT *` in production**: Always specify exactly the columns you need (e.g., `SELECT first_name, email FROM users`). It saves memory, speeds up queries, and prevents accidentally exposing sensitive columns like `password_hash`.

2. **Never store plain-text passwords**: Always use `bcrypt` in Node.js to hash passwords *before* insertion:
   ```javascript
   import bcrypt from 'bcrypt';
   const hash = await bcrypt.hash(password, 10); // 10 = salt rounds
   ```

3. **Use Parameterized Queries ($1, $2)**: **Never** concatenate user input into SQL strings — this prevents SQL injection attacks:
   ```javascript
   // ❌ DANGEROUS (SQL Injection)
   db.query(`SELECT * FROM users WHERE email = '${email}'`);

   // ✅ SAFE (Parameterized)
   db.query('SELECT * FROM users WHERE email = $1', [email]);
   ```

4. **Use Migrations**: When changing the database structure (adding a column, creating a table), write migration scripts instead of manually editing via pgAdmin. This ensures every developer's database matches exactly.

5. **Always include timestamps**: Every table should have `created_at` and `updated_at` columns. They are invaluable for debugging ("When was this record last modified?").
