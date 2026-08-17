import { setToken, hasToken, deleteToken } from '../utils/tokenStore.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const isProd = process.env.NODE_ENV === 'production';

export async function storeRefreshToken(userId, tokenId) {
  await setToken(userId, tokenId);
}

export async function isRefreshTokenValid(userId, tokenId) {
  return hasToken(userId, tokenId);
}

export async function revokeRefreshToken(userId, tokenId) {
  await deleteToken(userId, tokenId);
}

export function newTokenId() {
  return crypto.randomUUID();
}

export function generateAccessToken(user, res) {
  const payload = { userId: user.id, role: user.role };
  const token = jwt.sign(payload, process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET, { expiresIn: '15m' });
  res.cookie('accessToken', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: 15 * 60 * 1000
  });
  return token;
}

export function generateRefreshToken(userId, tokenId, res) {
  const payload = { userId, tokenId };
  const token = jwt.sign(payload, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
  return token;
}
