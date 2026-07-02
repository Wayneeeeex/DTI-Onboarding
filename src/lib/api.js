// Talks to the Express/Node backend.
// Set VITE_API_BASE_URL in your .env to point at the real backend.
const API_BASE_URL = typeof import.meta !== "undefined" && import.meta?.env?.VITE_API_BASE_URL || "http://localhost:5000/api";
export class ApiError extends Error {
  status;
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}
async function request(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    // non-JSON / empty response body
  }
  if (!res.ok) {
    const message = payload?.message || payload?.error || `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return payload;
}
function authHeader(token) {
  return token ? {
    Authorization: `Bearer ${token}`
  } : {};
}
export const api = {
  auth: {
    // POST /api/auth/login  { email, password } -> { token, user }
    login: (email, password) => request("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password
      })
    }),
    // POST /api/auth/register { fullName, email, employeeId, password } -> { token, user }
    register: payload => request("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
    // GET /api/auth/me -> { user }  (used to rehydrate a session from a stored JWT)
    me: token => request("/auth/me", {
      method: "GET",
      headers: authHeader(token)
    })
  },
  onboarding: {
    // GET /api/onboarding/modules -> { modules: ModuleItem[] }
    getModules: token => request("/onboarding/modules", {
      method: "GET",
      headers: authHeader(token)
    })
  },
  assistant: {
    // POST /api/assistant/chat { message, history } -> { reply }
    // Backend route is expected to eventually stream from an LLM provider;
    // this client treats it as a standard request/response for now.
    sendMessage: (token, message, history) => request("/assistant/chat", {
      method: "POST",
      headers: authHeader(token),
      body: JSON.stringify({
        message,
        history
      })
    })
  },
  settings: {
    // GET /api/users/me/settings -> { settings }
    get: token => request("/users/me/settings", {
      method: "GET",
      headers: authHeader(token)
    }),
    // PATCH /api/users/me/settings { ...toggles } -> { settings }
    update: (token, settings) => request("/users/me/settings", {
      method: "PATCH",
      headers: authHeader(token),
      body: JSON.stringify(settings)
    })
  }
};
export const TOKEN_STORAGE_KEY = "dti_onboarding_token";