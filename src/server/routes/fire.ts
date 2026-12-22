import { Router } from 'express';
import { getFireOverview, getFireSources } from '../services/fireService';

export const fireRouter = Router();

fireRouter.get('/overview', async (_req, res) => {
  try {
    res.json(await getFireOverview());
  } catch {
    res.status(503).json({ status: 'error', message: 'Fire intelligence is temporarily unavailable' });
  }
});

fireRouter.get('/sources', async (_req, res) => {
  try {
    res.json({ status: 'success', data: await getFireSources() });
  } catch {
    res.status(503).json({ status: 'error', message: 'Fire source status is temporarily unavailable' });
  }
});
