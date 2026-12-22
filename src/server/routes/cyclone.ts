import { Router } from 'express';
import { getCycloneEvent, getCycloneOverview, getCycloneSources } from '../services/cycloneService';

export const cycloneRouter = Router();

const EVENT_ID_PATTERN = /^\d{1,10}-\d{1,5}$/;

cycloneRouter.get('/overview', async (_req, res) => {
  try {
    res.json(await getCycloneOverview());
  } catch {
    res.status(503).json({ status: 'error', message: 'Cyclone intelligence is temporarily unavailable' });
  }
});

cycloneRouter.get('/sources', async (_req, res) => {
  try {
    res.json({ status: 'success', data: await getCycloneSources() });
  } catch {
    res.status(503).json({ status: 'error', message: 'Cyclone source status is temporarily unavailable' });
  }
});

cycloneRouter.get('/event/:id', async (req, res) => {
  const id = req.params.id;
  if (!EVENT_ID_PATTERN.test(id)) {
    return res.status(400).json({ status: 'error', message: 'Invalid cyclone event identifier' });
  }
  try {
    const detail = await getCycloneEvent(id);
    if (!detail) return res.status(404).json({ status: 'error', message: 'Cyclone event not found in the current GDACS feed' });
    res.json({ status: 'success', data: detail });
  } catch {
    res.status(503).json({ status: 'error', message: 'Cyclone event geometry is temporarily unavailable' });
  }
});
