// MySQL-based refresh token store — replaces Redis entirely.
// Tokens are stored in the RefreshToken table with an expiry column.
// An automatic cleanup runs on first use + every hour.
import { query } from './db.js';
import { IDLE_TIMEOUT_MS } from '../../shared/sessionPolicy.js';

// Ensure the table exists (safe to call multiple times)
async function ensureTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS RefreshToken (
      id VARCHAR(191) PRIMARY KEY,
      userId VARCHAR(191) NOT NULL,
      expiresAt DATETIME NOT NULL,
      INDEX idx_refresh_user (userId),
      INDEX idx_refresh_expiry (expiresAt)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `, []);
}

async function cleanup() {
  try {
    await query(`DELETE FROM RefreshToken WHERE expiresAt < NOW()`, []);
    await query(`DELETE FROM AuthSession WHERE expiresAtMs <= ? OR lastActivityAtMs <= ?`,
      [Date.now(), Date.now() - IDLE_TIMEOUT_MS]);
  } catch {}
}

// Initialize on first use, not at import time (safe for unit tests/tools).
let initialization;
function ready() {
  if (!initialization) {
    initialization = ensureTable().then(() => {
      cleanup();
      setInterval(cleanup, 60 * 60 * 1000).unref();
    }).catch(error => {
      initialization = undefined;
      throw error;
    });
  }
  return initialization;
}

// Store a tokenId for userId
export async function setToken(userId, tokenId, expiresAtMs) {
  await ready();
  const key = `${userId}:${tokenId}`;
  const expiresAt = new Date(expiresAtMs);
  await query(
    `INSERT INTO RefreshToken (id, userId, expiresAt) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE expiresAt = VALUES(expiresAt)`,
    [key, userId, expiresAt]
  );
}

// Check if a tokenId is valid for userId
export async function hasToken(userId, tokenId) {
  await ready();
  const key = `${userId}:${tokenId}`;
  const row = await query(
    `SELECT id FROM RefreshToken WHERE id = ? AND expiresAt > NOW() LIMIT 1`,
    [key]
  );
  return row.length > 0;
}

// Delete a specific tokenId for userId
export async function deleteToken(userId, tokenId) {
  await ready();
  const key = `${userId}:${tokenId}`;
  await query(`DELETE FROM RefreshToken WHERE id = ?`, [key]);
}

// Brief, non-extendable overlap for simultaneous refreshes (e.g. HTTP NAS tabs
// without Web Locks). Logout still revokes the entire AuthSession immediately.
export async function retireToken(userId, tokenId) {
  await ready();
  await query(`UPDATE RefreshToken SET expiresAt = LEAST(expiresAt, ?)
    WHERE id = ? AND expiresAt > NOW()`, [new Date(Date.now() + 10000), `${userId}:${tokenId}`]);
}
