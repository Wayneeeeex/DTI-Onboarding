import { setToken, hasToken, deleteToken, retireToken } from '../utils/tokenStore.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { sessionCookieOptions } from './sessionCookies.js';

export async function storeRefreshToken(userId, tokenId, expiresAtMs) {
  await setToken(userId, tokenId, expiresAtMs);
}

export async function isRefreshTokenValid(userId, tokenId) {
  return hasToken(userId, tokenId);
}

export async function revokeRefreshToken(userId, tokenId) {
  await deleteToken(userId, tokenId);
}

export async function retireRefreshToken(userId, tokenId) {
  await retireToken(userId, tokenId);
}

export function newTokenId() {
  return crypto.randomUUID();
}

export function generateAccessToken(user, res, session) {
  const payload = { userId: user.id, role: user.role, sessionId: session.id };
  const expiresIn = Math.max(1, Math.min(15 * 60, Math.floor((session.expiresAtMs - Date.now()) / 1000)));
  const token = jwt.sign(payload, process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET, { expiresIn });
  res.cookie('accessToken', token, sessionCookieOptions(res.req, expiresIn * 1000));
  return token;
}

export function generateRefreshToken(userId, tokenId, res, session) {
  const payload = { userId, tokenId, sessionId: session.id };
  const expiresIn = Math.max(1, Math.floor((session.expiresAtMs - Date.now()) / 1000));
  const token = jwt.sign(payload, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET, { expiresIn });
  res.cookie('refreshToken', token, sessionCookieOptions(res.req, expiresIn * 1000));
  return token;
}
