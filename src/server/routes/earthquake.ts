import { Router } from 'express';
import { getEarthquakeOverview, getEarthquakeSources } from '../services/earthquakeService';

export const earthquakeRouter = Router();

earthquakeRouter.get('/overview', async (_req, res) => {
  try {
    res.json(await getEarthquakeOverview());
  } catch {
    res.status(503).json({ status: 'error', message: 'Earthquake intelligence is temporarily unavailable' });
  }
});

earthquakeRouter.get('/sources', async (_req, res) => {
  try {
    res.json({ status: 'success', data: await getEarthquakeSources() });
  } catch {
    res.status(503).json({ status: 'error', message: 'Earthquake source status is temporarily unavailable' });
  }
});
