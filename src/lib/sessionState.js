export const SESSION_DETAILS_KEY = 'dti_onboarding_session';
let details = null;

export function saveSessionDetails(session) {
  if (!session?.sessionId || !Number.isFinite(session.expiresAt) ||
      !Number.isFinite(session.idleExpiresAt) || !Number.isFinite(session.serverNow)) return;
  const previous = getSessionDetails();
  // Slow responses and other tabs must not roll back a newer idle deadline.
  if (previous?.sessionId === session.sessionId && previous.serverNow > session.serverNow) return;
  details = { ...session, receivedAt: Date.now() };
  try { window.localStorage.setItem(SESSION_DETAILS_KEY, JSON.stringify(details)); } catch { /* memory fallback */ }
  window.dispatchEvent(new CustomEvent('dti:session-updated'));
}

export function clearSessionDetails() {
  details = null;
  try { window.localStorage.removeItem(SESSION_DETAILS_KEY); } catch { /* storage unavailable */ }
}

export function getSessionDetails() {
  try {
    const stored = window.localStorage.getItem(SESSION_DETAILS_KEY);
    if (stored) return JSON.parse(stored);
  } catch { /* memory fallback */ }
  return details;
}

export function tokenSessionId(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).sessionId || null;
  } catch { return null; }
}

// Convert server deadlines to local-clock deadlines, including time spent asleep.
export function sessionDeadlines(session) {
  const offset = session.receivedAt - session.serverNow;
  return { idle: session.idleExpiresAt + offset, absolute: session.expiresAt + offset };
}
