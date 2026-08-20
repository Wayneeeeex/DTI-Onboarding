import "dotenv/config";
import mysql from "mysql2/promise";
import crypto from "crypto";

// dateStrings: true makes MySQL return DATETIME columns as plain
// "YYYY-MM-DD HH:MM:SS" strings instead of JS Date objects. Without
// this, mysql2 converts DATETIME values into Date objects that later
// get serialized to JSON as UTC, silently shifting times by your
// timezone offset (e.g. 10:00 AM becoming 6:00 PM for UTC+8).
const pool = mysql.createPool({
  uri: process.env.DATABASE_URL,
  dateStrings: true
});

export const db = pool;

export function genId() {
  return crypto.randomUUID();
}

export const connectDB = async () => {
  try {
    const conn = await pool.getConnection();
    conn.release();
    console.log("✅ MySQL Database connected successfully");
  } catch (err) {
    console.error("❌ MySQL connection failed:", err.message);
    process.exit(1);
  }
};

export const disconnectDB = async () => {
  await pool.end();
};

// Convenience helpers
export async function query(sql, params) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

export async function queryOne(sql, params) {
  const [rows] = await pool.execute(sql, params);
  return rows[0] || null;
}

export default pool;