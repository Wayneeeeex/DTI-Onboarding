import { query, queryOne, genId } from '../utils/db.js';
import {
  IDLE_TIMEOUT_MS, MAX_SESSION_MS, MAX_SESSION_TOTAL_MS, SESSION_EXTENSION_MS,
  canExtendSession, sessionExpired
} from '../../shared/sessionPolicy.js';

// Epoch milliseconds avoid timezone conversion of MySQL DATETIME strings.
export function createSessionService({ execute, findOne, newId, now = Date.now }) {
  return {
    async create(userId) {
      const time = now();
      const session = { id: newId(), userId, createdAtMs: time, lastActivityAtMs: time, expiresAtMs: time + MAX_SESSION_MS };
      await execute(`INSERT INTO AuthSession (id, userId, createdAtMs, lastActivityAtMs, expiresAtMs) VALUES (?,?,?,?,?)`,
        [session.id, userId, time, time, session.expiresAtMs]);
      return session;
    },
    async get(userId, sessionId) {
      if (!userId || !sessionId) return null;
      const session = await findOne(`SELECT * FROM AuthSession WHERE id = ? AND userId = ?`, [sessionId, userId]);
      return sessionExpired(session, now()) ? null : session;
    },
    async touch(userId, sessionId) {
      const time = now();
      // An expired session must never be revived by a late activity request.
      await execute(`UPDATE AuthSession SET lastActivityAtMs = GREATEST(lastActivityAtMs, ?)
        WHERE id = ? AND userId = ? AND expiresAtMs > ? AND lastActivityAtMs > ?`,
      [time, sessionId, userId, time, time - IDLE_TIMEOUT_MS]);
      return this.get(userId, sessionId);
    },
    async extend(userId, sessionId) {
      if (!userId || !sessionId) return null;
      const time = now();
      const session = await findOne(`SELECT * FROM AuthSession WHERE id = ? AND userId = ?`, [sessionId, userId]);
      // Idle-expired sessions stay expired; extension only moves the absolute deadline.
      if (sessionExpired(session, time) || !canExtendSession(session)) return null;
      const expiresAtMs = Number(session.expiresAtMs);
      const extensionCount = Number(session.extensionCount || 0);
      const extendedTo = Math.min(expiresAtMs + SESSION_EXTENSION_MS, Number(session.createdAtMs) + MAX_SESSION_TOTAL_MS);
      // Conditional on the values we read so concurrent requests cannot extend twice.
      await execute(`UPDATE AuthSession SET expiresAtMs = ?, extensionCount = extensionCount + 1, extendedAtMs = ?
        WHERE id = ? AND userId = ? AND extensionCount = ? AND expiresAtMs = ?`,
      [extendedTo, time, sessionId, userId, extensionCount, expiresAtMs]);
      return this.get(userId, sessionId);
    },
    async revoke(userId, sessionId) {
      if (userId && sessionId) await execute(`DELETE FROM AuthSession WHERE id = ? AND userId = ?`, [sessionId, userId]);
    }
  };
}

export const sessions = createSessionService({ execute: query, findOne: queryOne, newId: genId });
