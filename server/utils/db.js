import "dotenv/config";
import mysql from "mysql2/promise";
import crypto from "crypto";

const pool = mysql.createPool(process.env.DATABASE_URL);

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
