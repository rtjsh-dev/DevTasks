import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import swaggerUi from 'swagger-ui-express';
import { config } from './config.js';
import { HttpError } from './lib/errors.js';
import { requireUser, requireVerified } from './middleware/auth.js';
import { errorHandler, sameOriginOnly } from './middleware/http.js';
import { openapi } from './openapi.js';
import { analyticsRoutes, notificationRoutes, reminderRoutes } from './routes/activity.js';
import { authRoutes } from './routes/auth.js';
import { focusRoutes } from './routes/focus.js';
import { meRoutes } from './routes/me.js';
import { taskRoutes } from './routes/tasks.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.TRUST_PROXY);
  app.use(helmet());

  app.get('/api/health', (_req, res) => {
    const connected = mongoose.connection.readyState === mongoose.ConnectionStates.connected;
    res.status(connected ? 200 : 503).json({ ok: connected });
  });
  app.get('/api/openapi.json', (_req, res) => void res.json(openapi));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'DevTasks API' }));

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', sameOriginOnly, cookieParser());
  // Only the import accepts a large body.
  app.use('/api/tasks/import', requireVerified, express.json({ limit: '3mb' }));
  app.use('/api', express.json({ limit: '200kb' }));

  app.use('/api/auth', authRoutes());
  app.use('/api/me', requireUser, meRoutes);
  app.use('/api/tasks', requireVerified, taskRoutes);
  app.use('/api/reminders', requireVerified, reminderRoutes);
  app.use('/api/notifications', requireVerified, notificationRoutes);
  app.use('/api/analytics', requireVerified, analyticsRoutes);
  app.use('/api/focus', requireVerified, focusRoutes);

  app.use('/api', () => {
    throw new HttpError(404, 'not_found', 'There is nothing at this address.');
  });
  app.use(errorHandler);
  return app;
}
