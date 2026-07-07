import { redisClient } from '../utils/redis.js';
import crypto from 'crypto';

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
