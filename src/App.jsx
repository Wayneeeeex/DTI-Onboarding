import { useState, useEffect } from "react";
import { api, TOKEN_STORAGE_KEY } from "./lib/api";
import FullScreenLoader from "./components/FullScreenLoader";
import LoginView from "./pages/LoginView";
import DashboardView from "./pages/DashboardView";

export default function App() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [restoringSession, setRestoringSession] = useState(true);

  // On mount, try to rehydrate a session from a previously stored JWT.
  useEffect(() => {
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
    if (!stored) {
      setRestoringSession(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        // Ready to hit: GET /api/auth/me
        const {
          user: fetchedUser
        } = await api.auth.me(stored);
        if (!cancelled) {
          setToken(stored);
          setUser(fetchedUser);
        }
      } catch (err) {
        console.warn("[auth] stored session invalid, clearing:", err);
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      } finally {
        if (!cancelled) setRestoringSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  function handleAuthSuccess(nextToken, nextUser) {
    setToken(nextToken);
    setUser(nextUser);
    try {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    } catch {
      // localStorage unavailable — session simply won't persist on refresh
    }
  }
  function handleLogout() {
    setToken(null);
    setUser(null);
    try {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  if (restoringSession) return <FullScreenLoader />;
  const view = token && user ? "dashboard" : "login";
  return view === "login" ? <LoginView onAuthSuccess={handleAuthSuccess} /> : <DashboardView user={user} token={token} onLogout={handleLogout} />;
}
