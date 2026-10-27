export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const MAX_SESSION_MS = 5 * 60 * 60 * 1000;
export const SESSION_WARNING_MS = 2 * 60 * 1000;

export function sessionExpired(session, now = Date.now()) {
  return !session || !Number.isFinite(Number(session.expiresAtMs)) ||
    !Number.isFinite(Number(session.lastActivityAtMs)) ||
    now >= Number(session.expiresAtMs) ||
    now >= Number(session.lastActivityAtMs) + IDLE_TIMEOUT_MS;
}

export function sessionDetails(session, now = Date.now()) {
  return {
    sessionId: session.id,
    expiresAt: Number(session.expiresAtMs),
    idleExpiresAt: Number(session.lastActivityAtMs) + IDLE_TIMEOUT_MS,
    serverNow: now
  };
}
