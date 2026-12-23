import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
import { createServer } from 'http';
import { PrismaClient } from '@prisma/client';
import { getJwtSecret } from './utils/jwt';
import { expressCorsOptions } from './config/cors';
import { authRouter } from './routes/auth';
import { notesRouter } from './routes/notes';
import { tagsRouter } from './routes/tags';
import { usersRouter } from './routes/users';
import { analyticsRouter } from './routes/analytics';
import { feedbackRouter } from './routes/feedback';
import { settingsRouter } from './routes/settings';
import { chatRouter } from './routes/chat';
import uploadRouter from './routes/upload';
import { onboardingRouter } from './routes/onboarding';
import { studyGroupsRouter } from './routes/studyGroups';
import { collectionsRouter } from './routes/collections';
import { initializeSocket } from './services/socket';

// Load environment variables and fail fast if JWT_SECRET is missing or empty
dotenv.config();
getJwtSecret();

// Create Express app
const app = express();
const httpServer = createServer(app);

// Trust reverse proxy headers (required for accurate rate limiting behind proxies)
app.set('trust proxy', 1);

// Initialize Socket.io
const io = initializeSocket(httpServer);
export { app, httpServer, io };

// Security headers & CORS allowlist
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors(expressCorsOptions));
app.use(express.json());

// Create and export Prisma client
export const prisma = new PrismaClient();

// Configure routes
app.use('/api/auth', authRouter);
app.use('/api/notes', notesRouter);
app.use('/api/tags', tagsRouter);
app.use('/api/users', usersRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/feedback', feedbackRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/chat', chatRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/onboarding', onboardingRouter);
app.use('/api/study-groups', studyGroupsRouter);
app.use('/api/collections', collectionsRouter);

// Static files - use absolute paths to ensure consistency
const uploadsPath = path.resolve(path.join(__dirname, '../uploads'));
console.log('Serving uploads from absolute path:', uploadsPath);
app.use('/uploads', express.static(uploadsPath));

const profilesPath = path.resolve(path.join(__dirname, '../uploads/profiles'));
console.log('Serving profile uploads from absolute path:', profilesPath);
app.use('/uploads/profiles', express.static(profilesPath));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// Reject disallowed CORS origins cleanly with 403
app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'Not allowed by CORS' });
  }
  return next(err);
});

// Start server only when executed directly
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`WebSocket server initialized`);
  });
}
