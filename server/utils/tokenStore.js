// MySQL-based refresh token store — replaces Redis entirely.
// Tokens are stored in the RefreshToken table with an expiry column.
// An automatic cleanup runs on startup + every hour.
import { query } from './db.js';

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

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
  } catch {}
}

// Initialize: create table + first cleanup
ensureTable().then(() => {
  cleanup();
  // Hourly cleanup
  setInterval(cleanup, 60 * 60 * 1000);
}).catch(err => console.error('RefreshToken table init error:', err));

// Store a tokenId for userId
export async function setToken(userId, tokenId) {
  const key = `${userId}:${tokenId}`;
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);
  await query(
    `INSERT INTO RefreshToken (id, userId, expiresAt) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE expiresAt = VALUES(expiresAt)`,
    [key, userId, expiresAt]
  );
}

// Check if a tokenId is valid for userId
export async function hasToken(userId, tokenId) {
  const key = `${userId}:${tokenId}`;
  const row = await query(
    `SELECT id FROM RefreshToken WHERE id = ? AND expiresAt > NOW() LIMIT 1`,
    [key]
  );
  return row.length > 0;
}

// Delete a specific tokenId for userId
export async function deleteToken(userId, tokenId) {
  const key = `${userId}:${tokenId}`;
  await query(`DELETE FROM RefreshToken WHERE id = ?`, [key]);
}
