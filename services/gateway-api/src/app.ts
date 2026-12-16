import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.js';
import { alertsRouter } from './routes/alerts.js';
import { authRouter } from './routes/auth.js';
import { gisRouter } from './routes/gis.js';
import { incidentsRouter } from './routes/incidents.js';
import { intelligenceRouter } from './routes/intelligence.js';
import { operationsRouter } from './routes/operations.js';
import { wsHub } from './services/wsHub.js';
import { repo } from './store/repository.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || config.corsOrigins.includes(origin)) {
          cb(null, true);
        } else {
          cb(new Error('CORS origin denied'));
        }
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });
  const authLimiter = rateLimit({
    windowMs: 60_000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/', apiLimiter);
  app.use('/api/auth/login', authLimiter);

  app.get('/health', async (_req, res) => {
    const dbStatus = await repo.checkDbHealth();
    res.json({
      status: 'ok',
      service: 'brg-gateway-api',
      version: '2.0.0',
      database: dbStatus,
      wsClients: wsHub.getConnectedCount(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/incidents', incidentsRouter);
  app.use('/api/alerts', alertsRouter);
  app.use('/api/ops', operationsRouter);
  app.use('/api/intelligence', intelligenceRouter);
  app.use('/api/gis', gisRouter);

  // Centralized error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.message === 'CORS origin denied' ? 403 : 500;
    res.status(status).json({
      error: status === 403 ? 'CORS origin denied' : 'Internal server error',
    });
  });

  return app;
}

