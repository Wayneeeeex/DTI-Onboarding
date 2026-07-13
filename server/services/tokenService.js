import { redisClient } from '../utils/redis.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export async function storeRefreshToken(userId, tokenId) {
  await redisClient.set(`refresh:${userId}:${tokenId}`, '1', { EX: REFRESH_TTL_SECONDS });
}

export async function isRefreshTokenValid(userId, tokenId) {
  const exists = await redisClient.get(`refresh:${userId}:${tokenId}`);
  return Boolean(exists);
}

export async function revokeRefreshToken(userId, tokenId) {
  await redisClient.del(`refresh:${userId}:${tokenId}`);
}

export function newTokenId() {
  return crypto.randomUUID();
}

export function generateAccessToken(user, res) {
  const payload = { userId: user.id, role: user.role }
  const token = jwt.sign(payload, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
  res.cookie("accessToken", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 15 * 60 * 1000 // 15 minutes
  })
  return token;
}

export function generateRefreshToken(userId, tokenId, res) {
  const payload = { userId, tokenId }
  const token = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
  res.cookie("refreshToken", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  })
  return token;
}
