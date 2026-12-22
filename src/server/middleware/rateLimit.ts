import type { RequestHandler } from 'express';

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 300;
const MAX_TRACKED_CLIENTS = 10_000;

const hits = new Map<string, number[]>();

function clientKey(req: Parameters<RequestHandler>[0]): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

/**
 * Baseline per-client rate limit for /api (300 requests per minute).
 * In-memory and per-instance: it dampens abusive bursts on a single server
 * and is not a substitute for an edge/gateway limiter in a multi-instance deployment.
 */
export const apiRateLimit: RequestHandler = (req, res, next) => {
  const now = Date.now();
  const key = clientKey(req);
  const recent = (hits.get(key) ?? []).filter((timestamp) => now - timestamp < WINDOW_MS);

  if (recent.length >= MAX_REQUESTS) {
    hits.set(key, recent);
    const retryAfter = Math.max(1, Math.ceil((WINDOW_MS - (now - recent[0])) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    res.setHeader('RateLimit-Limit', String(MAX_REQUESTS));
    res.setHeader('RateLimit-Remaining', '0');
    res.setHeader('RateLimit-Reset', String(retryAfter));
    return res.status(429).json({ status: 'error', message: 'Too many requests. Try again shortly.' });
  }

  recent.push(now);
  if (hits.size > MAX_TRACKED_CLIENTS && !hits.has(key)) {
    const oldest = hits.keys().next().value;
    if (oldest !== undefined) hits.delete(oldest);
  }
  hits.set(key, recent);
  res.setHeader('RateLimit-Limit', String(MAX_REQUESTS));
  res.setHeader('RateLimit-Remaining', String(Math.max(0, MAX_REQUESTS - recent.length)));
  next();
};
