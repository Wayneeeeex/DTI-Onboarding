# 🔌 API Reference: Connecting Frontend & Backend

The API is the bridge between our React frontend and our PostgreSQL database. This document covers how to design endpoints, how to call them, and the standards every developer on the team must follow.

## The Core Rule: JSON Everywhere
Our Express API only speaks one language: **JSON** (JavaScript Object Notation). 
* When the frontend **sends** data to the backend, it must be formatted as JSON.
* When the backend **responds**, it will always respond with JSON.
* The `Content-Type` header on all requests should be `application/json`.

## Understanding HTTP Methods

Before diving into endpoints, make sure you understand what each HTTP method means:

| Method | Purpose | Has Body? | Example |
| :--- | :--- | :--- | :--- |
| `GET` | Retrieve data | ❌ No | Fetch a list of users |
| `POST` | Create new data | ✅ Yes | Register a new user |
| `PUT` | Replace data entirely | ✅ Yes | Overwrite an entire user profile |
| `PATCH` | Update data partially | ✅ Yes | Change just the user's name |
| `DELETE` | Remove data | ❌ No | Delete a user account |

> **Tip:** `GET` and `DELETE` send data via URL parameters (e.g., `/api/users/5`). `POST`, `PUT`, and `PATCH` send data in the request body as JSON.

## How to Call the API from React

### Basic GET Request (Fetching data)
```jsx
import { useState, useEffect } from 'react';

const UserList = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const response = await fetch('/api/users');
        const json = await response.json();

        if (json.success) {
          setUsers(json.data);
        } else {
          setError(json.error.message);
        }
      } catch (err) {
        setError("Failed to connect to the server.");
      } finally {
        setLoading(false);
      }
    };

    fetchUsers();
  }, []);

  if (loading) return <p>Loading users...</p>;
  if (error) return <p>Error: {error}</p>;

  return (
    <ul>
      {users.map(user => <li key={user.id}>{user.first_name}</li>)}
    </ul>
  );
};
```

### POST Request (Sending data)
```javascript
const handleRegister = async (formData) => {
  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',  // ← Always include this!
      },
      body: JSON.stringify({
        email: formData.email,
        password: formData.password,
        first_name: formData.firstName,
      }),
    });

    const json = await response.json();

    if (json.success) {
      // Redirect to login or dashboard
      console.log('Registration successful!', json.data);
    } else {
      // Show the error to the user
      alert(json.error.message);
    }
  } catch (err) {
    alert('Network error — is the backend running?');
  }
};
```

### Authenticated Request (Sending a JWT token)
```javascript
const fetchMyProfile = async () => {
  const token = localStorage.getItem('token'); // Retrieve saved JWT

  const response = await fetch('/api/users/me', {
    headers: {
      'Authorization': `Bearer ${token}`,  // ← Attach token here
    },
  });

  const json = await response.json();
  return json.data; // The user's profile
};
```

## Standard Response Format

To keep our frontend data fetching predictable and uniform, **all** API responses follow this strict format.

### Success Response (2xx)
```json
{
  "success": true,
  "data": {
    "id": "abc-123",
    "first_name": "Julio",
    "email": "julio@example.com"
  }
}
```

### Success Response with List + Pagination
```json
{
  "success": true,
  "data": [
    { "id": "abc-123", "first_name": "Julio" },
    { "id": "def-456", "first_name": "John" }
  ],
  "meta": {
    "total": 150,
    "page": 1,
    "limit": 10,
    "totalPages": 15
  }
}
```

### Error Response (4xx Client Error)
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The email provided is invalid."
  }
}
```

### Error Response (5xx Server Error)
```json
{
  "success": false,
  "error": {
    "code": "INTERNAL_ERROR",
    "message": "An unexpected error occurred. Please try again later."
  }
}
```

> ⚠️ **Never expose stack traces or database error details** in production error responses. Log them on the server, but send a generic message to the client.

## HTTP Status Codes We Use

| Code | Name | When to use |
| :--- | :--- | :--- |
| `200` | OK | Successfully retrieved or updated data |
| `201` | Created | Successfully created a new resource (e.g., new user) |
| `204` | No Content | Successful delete (nothing to return) |
| `400` | Bad Request | Invalid input (missing fields, wrong format) |
| `401` | Unauthorized | No token provided, or token is invalid/expired |
| `403` | Forbidden | Token is valid but user lacks permission (e.g., non-admin trying admin action) |
| `404` | Not Found | The requested resource doesn't exist |
| `409` | Conflict | Duplicate entry (e.g., email already registered) |
| `500` | Internal Server Error | Something broke on the server — this is a bug |

## API Endpoints

### Health Check
| Method | Endpoint | Auth? | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | ❌ | Check if the server is running |

**Response:**
```json
{ "status": "ok", "message": "PERN stack backend is running" }
```

---

### Authentication (`/api/auth`)
| Method | Endpoint | Auth? | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | ❌ | Create a new user account |
| `POST` | `/api/auth/login` | ❌ | Log in and receive a JWT token |
| `GET` | `/api/auth/me` | ✅ | Get the currently logged-in user's profile |

**POST `/api/auth/register`**
```json
// Request Body
{
  "email": "julio@example.com",
  "password": "SecurePass123!",
  "first_name": "Julio",
  "last_name": "Doe"
}

// Response (201 Created)
{
  "success": true,
  "data": {
    "id": "uuid-here",
    "email": "julio@example.com",
    "first_name": "Julio"
  }
}
```

**POST `/api/auth/login`**
```json
// Request Body
{
  "email": "julio@example.com",
  "password": "SecurePass123!"
}

// Response (200 OK)
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": "uuid-here",
      "email": "julio@example.com",
      "role": "trainee"
    }
  }
}
```

---

### Users (`/api/users`)
| Method | Endpoint | Auth? | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users` | ✅ (Admin) | List all users |
| `GET` | `/api/users/:id` | ✅ | Get a specific user by ID |
| `PUT` | `/api/users/:id` | ✅ | Update a user's profile |
| `DELETE` | `/api/users/:id` | ✅ (Admin) | Delete a user account |

---

### Onboarding Tasks (`/api/tasks`) — Example Domain
| Method | Endpoint | Auth? | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tasks` | ✅ | List all available onboarding tasks |
| `POST` | `/api/tasks` | ✅ (Admin) | Create a new task |
| `PATCH` | `/api/tasks/:taskId/status` | ✅ | Update a user's progress on a task |

## Pagination

For endpoints that return lists, we support offset-based pagination via query parameters.

**Request:** `GET /api/users?page=2&limit=10`

The backend reads `page` and `limit` from the query string, calculates the SQL `OFFSET`, and returns the correct slice of data along with the `meta` object shown above.

## Error Handling Pattern (Backend)

Every controller should follow this pattern to ensure errors are always returned in the standard format:

```javascript
export const getUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await db.query('SELECT * FROM users WHERE id = $1', [id]);

    if (user.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'User not found.' }
      });
    }

    res.json({ success: true, data: user.rows[0] });
  } catch (error) {
    console.error('getUser error:', error);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }
    });
  }
};
```
