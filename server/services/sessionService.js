import { query, queryOne, genId } from '../utils/db.js';
import { IDLE_TIMEOUT_MS, MAX_SESSION_MS, sessionExpired } from '../../shared/sessionPolicy.js';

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
    async revoke(userId, sessionId) {
      if (userId && sessionId) await execute(`DELETE FROM AuthSession WHERE id = ? AND userId = ?`, [sessionId, userId]);
    }
  };
}

export const sessions = createSessionService({ execute: query, findOne: queryOne, newId: genId });
