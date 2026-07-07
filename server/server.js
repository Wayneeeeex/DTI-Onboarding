import express from 'express';
import path from 'path';
import helmet from 'helmet';
import compression from 'compression';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config({ path: `.env.${process.env.NODE_ENV || 'development'}` });
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: '.env' });
}

import { authLimiter } from './middlewares/rateLimiter.js';
import { getRedisClient } from './utils/redis.js';

import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import moduleRoutes from './routes/moduleRoutes.js';
import adviceRoutes from './routes/adviceRoutes.js';
import meetingRoutes from './routes/meetingRoutes.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(helmet());
app.use(compression());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

// Initialize Redis connection early
getRedisClient().then(() => console.log('Redis connected via getRedisClient'));

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/modules', moduleRoutes);
app.use('/api/advice', adviceRoutes);
app.use('/api/meetings', meetingRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running via server/server.js' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Dev server running on http://localhost:${PORT}`));

export default app;
