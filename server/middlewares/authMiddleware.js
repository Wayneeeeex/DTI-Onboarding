import jwt from 'jsonwebtoken';
import { sessions } from '../services/sessionService.js';

export function createAuthenticate({ verify = jwt.verify, sessionStore = sessions } = {}) {
  return async function authenticate(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized: No token provided' });
    }

    const token = authHeader.split(' ')[1];
    try {
      const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
      const decoded = verify(token, secret);
      const session = await sessionStore.get(decoded.userId, decoded.sessionId);
      if (!session) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
      req.user = decoded;
      req.session = session;
      return next();
    } catch (err) {
      if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(err.name)) {
        return res.status(401).json({ error: 'Unauthorized: Invalid token' });
      }
      console.error('Session validation failed:', err.message);
      return res.status(503).json({ error: 'Session validation is temporarily unavailable.' });
    }
  };
}

export const authenticate = createAuthenticate();
