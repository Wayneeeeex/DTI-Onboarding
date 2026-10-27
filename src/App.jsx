import { useState, useEffect, useRef, useCallback } from "react";
import { api, getSessionToken, setSessionToken, syncSessionToken, TOKEN_STORAGE_KEY } from "./lib/api";
import { ThemeProvider } from "./lib/ThemeContext";
import FullScreenLoader from "./components/ui/FullScreenLoader";
import LoginView from "./app/auth/LoginView";
import DashboardView from "./app/dashboard/DashboardView";
import PrivacyNoticeModal, { STORAGE_KEY as DPA_STORAGE_KEY } from "./components/PrivacyNoticeModal";
import FeedbackProvider from "./components/ui/FeedbackProvider";
import { useFeedback } from "./lib/feedback";
import SessionMonitor from "./components/SessionMonitor";

export default function App() {
  return <ThemeProvider><FeedbackProvider><AppContent /></FeedbackProvider></ThemeProvider>;
}

function AppContent() {
  const { resetFeedback, notify } = useFeedback();
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [restoringSession, setRestoringSession] = useState(true);
  const loggingOut = useRef(false);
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
    const stored = getSessionToken();
    if (!stored) {
      setRestoringSession(false);
      return;
    }
    setSessionToken(stored);
    let cancelled = false;
    (async () => {
      try {
        // Ready to hit: GET /api/auth/me
        const {
          user: fetchedUser
        } = await api.auth.me(stored);
        if (!cancelled) {
          setToken(getSessionToken());
          setUser(fetchedUser);
        }
      } catch (err) {
        console.warn("[auth] Could not restore the stored session:", err);
        if (!cancelled && err.status === 401) setSessionToken(null);
      } finally {
        if (!cancelled && !loggingOut.current) setRestoringSession(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  function handleAuthSuccess(nextToken, nextUser) {
    resetFeedback();
    setSessionToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }
  const handleLogout = useCallback(async (message) => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    resetFeedback();
    setRestoringSession(true);
    try {
      await api.auth.logout();
    } catch (error) {
      console.warn("[auth] Server logout could not be completed:", error);
    } finally {
      setToken(null);
      setUser(null);
      try {
        sessionStorage.removeItem("dti_onboarding_active_page");
      } catch { /* storage may be unavailable */ }
      loggingOut.current = false;
      setRestoringSession(false);
      if (typeof message === 'string') notify(message, 'info');
    }
  }, [resetFeedback, notify]);

  useEffect(() => {
    function handleUnauthorized() {
      console.warn("[auth] Session expired or unauthorized, resetting auth state...");
      handleLogout('Your session has expired. Please sign in again.');
    }
    function handleTokenRefreshed(event) {
      setToken(event.detail);
    }
    function handleStorage(event) {
      if (event.key !== TOKEN_STORAGE_KEY) return;
      const sameSession = syncSessionToken(event.newValue);
      if (!event.newValue) {
        resetFeedback();
        setToken(null);
        setUser(null);
      } else if (sameSession) setToken(event.newValue);
      else window.location.reload(); // Another tab signed in to a different session.
    }
    window.addEventListener("dti:unauthorized", handleUnauthorized);
    window.addEventListener("dti:token-refreshed", handleTokenRefreshed);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener("dti:unauthorized", handleUnauthorized);
      window.removeEventListener("dti:token-refreshed", handleTokenRefreshed);
      window.removeEventListener('storage', handleStorage);
    };
  }, [handleLogout, resetFeedback]);

  if (restoringSession) return <FullScreenLoader />;

    return (
      <>
        {!token || !user ? (
          <LoginView onAuthSuccess={handleAuthSuccess} />
        ) : (
          <>
            <DashboardView user={user} token={token} onLogout={handleLogout} onUpdateUser={setUser} />
            <SessionMonitor token={token} onExpire={handleLogout} />
          </>
        )}
        {showPrivacyNotice && (
          <PrivacyNoticeModal onAcknowledge={handlePrivacyAcknowledge} />
        )}
      </>
    );
  }
