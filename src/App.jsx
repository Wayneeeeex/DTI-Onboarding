import { useState, useEffect } from "react";
import { api, TOKEN_STORAGE_KEY } from "./lib/api";
import { ThemeProvider } from "./lib/ThemeContext";
import FullScreenLoader from "./components/ui/FullScreenLoader";
import LoginView from "./app/auth/LoginView";
import DashboardView from "./app/dashboard/DashboardView";
import PrivacyNoticeModal, { STORAGE_KEY as DPA_STORAGE_KEY } from "./components/PrivacyNoticeModal";

export default function App() {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [restoringSession, setRestoringSession] = useState(true);
  const [showPrivacyNotice, setShowPrivacyNotice] = useState(() => {
    try {
      return !window.localStorage.getItem(DPA_STORAGE_KEY);
    } catch {
      return true;
    }
  });

  function handlePrivacyAcknowledge() {
    try {
      window.localStorage.setItem(DPA_STORAGE_KEY, new Date().toISOString());
    } catch {
      // localStorage unavailable — notice just shows again on next load
    }
    setShowPrivacyNotice(false);
  }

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
      sessionStorage.removeItem("dti_onboarding_active_page");
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    function handleUnauthorized() {
      console.warn("[auth] Session expired or unauthorized, resetting auth state...");
      handleLogout();
    }
    window.addEventListener("dti:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("dti:unauthorized", handleUnauthorized);
  }, []);

  if (restoringSession) return <ThemeProvider><FullScreenLoader /></ThemeProvider>;

    return (
      <ThemeProvider>
        {!token || !user ? (
          <LoginView onAuthSuccess={handleAuthSuccess} />
        ) : (
          <DashboardView user={user} token={token} onLogout={handleLogout} onUpdateUser={setUser} />
        )}
        {showPrivacyNotice && (
          <PrivacyNoticeModal onAcknowledge={handlePrivacyAcknowledge} />
        )}
      </ThemeProvider>
    );
  }
