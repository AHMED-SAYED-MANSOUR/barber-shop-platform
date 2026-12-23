import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './modules/auth.js';
import { catalogRouter } from './modules/catalog.js';
import { availabilityRouter, bookingsRouter } from './modules/bookings.js';
import { adminRouter } from './modules/admin.js';
import { reviewsRouter } from './modules/reviews.js';
import { queueRouter } from './modules/queue.js';
import { loyaltyRouter } from './modules/loyalty.js';
import { suggestionsRouter } from './modules/suggestions.js';
import { waitRouter } from './modules/wait.js';
import { optionalAuth } from './middleware/auth.js';
import { mediaRouter } from './modules/media.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.APP_ORIGIN, credentials: true }));
  app.use(cookieParser());
  // Uploaded photos arrive as a base64 data URL, so this route reads its own larger body.
  app.use('/api/media', express.json({ limit: '6mb' }), mediaRouter);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));
  app.use('/api/auth', authRouter);
  app.use('/api', optionalAuth, catalogRouter);
  app.use('/api', availabilityRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/queue', queueRouter);
  app.use('/api/loyalty', loyaltyRouter);
  app.use('/api/suggestions', suggestionsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', waitRouter);

  // Serve the built customer site when it exists (single-process deploy).
  const webDist = join(dirname(fileURLToPath(import.meta.url)), '../../../web/dist');
  if (existsSync(webDist)) {
    app.use(express.static(webDist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(join(webDist, 'index.html')));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
