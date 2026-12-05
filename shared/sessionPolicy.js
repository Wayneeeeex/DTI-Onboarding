export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const MAX_SESSION_MS = 5 * 60 * 60 * 1000;
export const SESSION_WARNING_MS = 2 * 60 * 1000;
// One explicit, user-triggered extension per session, never past the total cap.
export const SESSION_EXTENSION_MS = 3 * 60 * 60 * 1000;
export const MAX_SESSION_EXTENSIONS = 1;
export const MAX_SESSION_TOTAL_MS = 8 * 60 * 60 * 1000;

export function sessionExpired(session, now = Date.now()) {
  return !session || !Number.isFinite(Number(session.expiresAtMs)) ||
    !Number.isFinite(Number(session.lastActivityAtMs)) ||
    now >= Number(session.expiresAtMs) ||
    now >= Number(session.lastActivityAtMs) + IDLE_TIMEOUT_MS;
}

export function canExtendSession(session) {
  if (!session) return false;
  const createdAtMs = Number(session.createdAtMs);
  const expiresAtMs = Number(session.expiresAtMs);
  const extensionCount = Number(session.extensionCount || 0);
  return Number.isFinite(createdAtMs) && Number.isFinite(expiresAtMs) &&
    extensionCount < MAX_SESSION_EXTENSIONS &&
    expiresAtMs < createdAtMs + MAX_SESSION_TOTAL_MS;
}

export function sessionDetails(session, now = Date.now()) {
  return {
    sessionId: session.id,
    expiresAt: Number(session.expiresAtMs),
    idleExpiresAt: Number(session.lastActivityAtMs) + IDLE_TIMEOUT_MS,
    serverNow: now,
    canExtend: canExtendSession(session)
  };
}
