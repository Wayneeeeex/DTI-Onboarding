import express from 'express';
import path from 'path';
import helmet from 'helmet';
import compression from 'compression';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { connectDB, disconnectDB } from './utils/db.js';
import { protectRequirementDownloads } from './services/localFileLinks.js';


dotenv.config({ path: '.env', override: true });
if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
  dotenv.config({ path: `.env.${process.env.NODE_ENV}`, override: true });
}

connectDB();

// Import Routes
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import moduleRoutes from './routes/moduleRoutes.js';
import supervisorRoutes from './routes/supervisorRoutes.js';
import employeeRoutes from './routes/employeeRoutes.js';
import userRoutes from './routes/userRoutes.js';
import fileRoutes from './routes/fileRoutes.js';
import heroaiRoutes from './routes/heroaiRoutes.js';
import { initCronJobs } from './services/cronService.js';
import { startUserImportCleanup } from './services/userImportDrafts.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(helmet({
  contentSecurityPolicy: false,
  hsts: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(compression());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
const jsonBody = express.json({ limit: '50mb' });
const urlencodedBody = express.urlencoded({ limit: '50mb', extended: true });
// PDF import bodies are parsed only AFTER admin/session authorization, with
// their own raw-PDF and small confirmation limits. Other routes keep their limits.
const isUserImport = req => {
  const pathname = req.path.toLowerCase();
  return pathname === '/api/admin/user-imports' || pathname.startsWith('/api/admin/user-imports/');
};
app.use((req, res, next) => isUserImport(req) ? next() : jsonBody(req, res, next));
app.use((req, res, next) => isUserImport(req) ? next() : urlencodedBody(req, res, next));
app.use(cookieParser());

// Serve static uploaded files fallback
app.use('/uploads', protectRequirementDownloads);
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads')));
app.use('/uploads', express.static(path.join(__dirname, './uploads')));

// Initialize Cron Jobs
initCronJobs();
startUserImportCleanup();

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/modules', moduleRoutes);
app.use('/api/supervisor', supervisorRoutes);
app.use('/api/me', employeeRoutes);
app.use('/api/users', userRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/heroai', heroaiRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running via server/server.js' });
});

// Serve pre-built React frontend from dist/
app.use(express.static(path.join(__dirname, '../dist')));

// SPA fallback — serve index.html for all non-API GET requests
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(__dirname, '../dist/index.html'));
  }
  next();
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => console.log(`✅ DTI Onboarding Portal running on http://localhost:${PORT}`));

// Handle promise rejection
process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection: ", err);
  server.close(async () => {
    await disconnectDB();
    process.exit(1);
  })
});


// Handle uncaught exception
process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception: ", err);
  server.close(async () => {
    await disconnectDB();
    process.exit(1);
  })
});


// SIGTERM graceful shutdown
process.on("SIGTERM", async () => {
  console.log("SIGTERM recieved, shutting down gracefully");
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  })
});

export default app;
