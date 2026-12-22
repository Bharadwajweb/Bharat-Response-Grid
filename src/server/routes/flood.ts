import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { FLOOD_STATIONS } from '../../data/floodStations';
import { assessFloodScenario, getFloodOverview, getFloodSources, getFloodStationAssessment } from '../services/floodService';

export const floodRouter = Router();

const ASSESS_WINDOW_MS = 60_000;
const ASSESS_MAX_REQUESTS = 30;
const assessHits = new Map<string, number[]>();

function limitScenarioRequests(req: Request, res: Response, next: NextFunction) {
  const key = req.ip ?? 'unknown';
  const now = Date.now();
  const recent = (assessHits.get(key) ?? []).filter((timestamp) => now - timestamp < ASSESS_WINDOW_MS);
  if (recent.length >= ASSESS_MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.ceil((ASSESS_WINDOW_MS - (now - recent[0])) / 1000)));
    return res.status(429).json({ status: 'error', message: 'Too many scenario assessments. Try again shortly.' });
  }
  recent.push(now);
  assessHits.set(key, recent);
  if (assessHits.size > 2000) {
    for (const [ip, timestamps] of assessHits) {
      if (!timestamps.some((timestamp) => now - timestamp < ASSESS_WINDOW_MS)) assessHits.delete(ip);
    }
  }
  next();
}

const scenarioSchema = z
  .strictObject({
    stationId: z.string().min(1).max(64).optional(),
    rainfall24hMm: z.number().min(0).max(2000).optional(),
    rainfall72hMm: z.number().min(0).max(5000).optional(),
    forecast24hMm: z.number().min(0).max(2000).optional(),
    dischargeAnomalyRatio: z.number().min(0).max(20).optional(),
    elevationM: z.number().min(0).max(9000).optional(),
    populationDensityPerSqKm: z.number().min(0).max(200000).optional(),
    drainageCapacity: z.number().min(0).max(1).optional(),
  })
  .refine(
    (value) => value.rainfall24hMm !== undefined || value.forecast24hMm !== undefined || value.dischargeAnomalyRatio !== undefined,
    { message: 'Provide at least one hazard input: rainfall24hMm, forecast24hMm or dischargeAnomalyRatio.' }
  );

floodRouter.get('/overview', async (_req, res) => {
  try {
    res.json(await getFloodOverview());
  } catch {
    res.status(503).json({ status: 'error', message: 'Flood intelligence is temporarily unavailable' });
  }
});

floodRouter.get('/stations', (_req, res) => {
  res.json({ status: 'success', total: FLOOD_STATIONS.length, data: FLOOD_STATIONS });
});

floodRouter.get('/sources', async (_req, res) => {
  try {
    res.json({ status: 'success', data: await getFloodSources() });
  } catch {
    res.status(503).json({ status: 'error', message: 'Flood source status is temporarily unavailable' });
  }
});

floodRouter.get('/station/:id', async (req, res) => {
  try {
    const assessment = await getFloodStationAssessment(req.params.id);
    if (!assessment) return res.status(404).json({ status: 'error', message: 'Flood station not found' });
    res.json({ status: 'success', data: assessment });
  } catch {
    res.status(503).json({ status: 'error', message: 'Flood station assessment is temporarily unavailable' });
  }
});

floodRouter.post('/assess', limitScenarioRequests, (req, res) => {
  const parsed = scenarioSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid scenario inputs',
      issues: parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
    });
  }
  const result = assessFloodScenario(parsed.data);
  if (!result) return res.status(404).json({ status: 'error', message: 'Baseline station not found' });
  res.json({ status: 'success', data: result });
});
