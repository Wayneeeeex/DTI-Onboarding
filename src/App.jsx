import { useState, useEffect, useRef } from "react";
import { api, getSessionToken, setSessionToken } from "./lib/api";
import { ThemeProvider } from "./lib/ThemeContext";
import FullScreenLoader from "./components/ui/FullScreenLoader";
import LoginView from "./app/auth/LoginView";
import DashboardView from "./app/dashboard/DashboardView";
import PrivacyNoticeModal, { STORAGE_KEY as DPA_STORAGE_KEY } from "./components/PrivacyNoticeModal";
import FeedbackProvider from "./components/ui/FeedbackProvider";
import { useFeedback } from "./lib/feedback";

export default function App() {
  return <ThemeProvider><FeedbackProvider><AppContent /></FeedbackProvider></ThemeProvider>;
}

function AppContent() {
  const { resetFeedback } = useFeedback();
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
  async function handleLogout() {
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
    }
  }

  useEffect(() => {
    function handleUnauthorized() {
      console.warn("[auth] Session expired or unauthorized, resetting auth state...");
      handleLogout();
    }
    function handleTokenRefreshed(event) {
      setToken(event.detail);
    }
    window.addEventListener("dti:unauthorized", handleUnauthorized);
    window.addEventListener("dti:token-refreshed", handleTokenRefreshed);
    return () => {
      window.removeEventListener("dti:unauthorized", handleUnauthorized);
      window.removeEventListener("dti:token-refreshed", handleTokenRefreshed);
    };
  }, []);

  if (restoringSession) return <FullScreenLoader />;

    return (
      <>
        {!token || !user ? (
          <LoginView onAuthSuccess={handleAuthSuccess} />
        ) : (
          <DashboardView user={user} token={token} onLogout={handleLogout} onUpdateUser={setUser} />
        )}
        {showPrivacyNotice && (
          <PrivacyNoticeModal onAcknowledge={handlePrivacyAcknowledge} />
        )}
      </>
    );
  }
