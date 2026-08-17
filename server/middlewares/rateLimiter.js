import rateLimit from 'express-rate-limit';

// Using in-memory store — no Redis required on this deployment.
// For high-traffic production, replace with a Redis or MySQL store.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 20 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' }
});
