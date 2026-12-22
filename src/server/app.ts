import express from 'express';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './auth';
import { apiRouter } from './routes/api';
import { persistentRouter } from './routes/persistent-incidents';
import { floodRouter } from './routes/flood';
import { cycloneRouter } from './routes/cyclone';
import { fireRouter } from './routes/fire';
import { earthquakeRouter } from './routes/earthquake';
import { apiRateLimit } from './middleware/rateLimit';
import { analysisSchemas } from './routes/analysis-validation';

export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=63072000');
  next();
});
const requireAuthConfiguration: express.RequestHandler = (_req, res, next) => {
  if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
    return res.status(503).json({ status: 'error', message: 'Authentication is unavailable' });
  }
  next();
};
app.all(/^\/api\/auth\/(?!login$|me$).*/, requireAuthConfiguration, toNodeHandler(auth));
app.use(express.json({ limit: '64kb' }));
app.use('/api', apiRateLimit);
app.use('/api/secure', requireAuthConfiguration, (req, res, next) => {
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    try {
      const origin = new URL(req.get('origin') || '');
      if (origin.host !== req.get('host') || !['https:', 'http:'].includes(origin.protocol)) throw new Error('Invalid origin');
    } catch { return res.status(403).json({ status: 'error', message: 'Invalid request origin' }); }
  }
  next();
}, persistentRouter);

app.use('/api/flood', floodRouter);
app.use('/api/cyclone', cycloneRouter);
app.use('/api/fire', fireRouter);
app.use('/api/earthquake', earthquakeRouter);

app.use('/api', (req, res, next) => {
  const path = req.path.toLowerCase().replace(/\/+$/, '');
  const purePostEndpoints = ['/decision/analyze', '/risk/analyze', '/routes/recommend', '/research/run', '/research/benchmark'];
  if (path === '/citizen/reports' && req.method === 'POST') return res.status(503).json({ status: 'error', message: 'Emergency report submission is unavailable. No report was received. Call 112 or your local emergency services.' });
  if (path.startsWith('/auth/') || path.startsWith('/incidents') || path.startsWith('/citizen/reports') || path === '/gis/all') {
    return res.status(503).json({ status: 'error', message: 'This legacy endpoint is unavailable. Use the authenticated API where available.' });
  }
  if (!['GET', 'HEAD'].includes(req.method) && !(req.method === 'POST' && purePostEndpoints.includes(path))) {
    return res.status(503).json({ status: 'error', message: 'This simulation operation is not available as a live update.' });
  }
  if (req.method === 'POST' && analysisSchemas[path]) {
    const result = analysisSchemas[path].safeParse(req.body);
    if (!result.success) return res.status(400).json({ status: 'error', message: 'Invalid analysis inputs', issues: result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })) });
    req.body = result.data;
  }
  next();
}, apiRouter);
