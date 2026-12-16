import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../security/rbac.js';
import { proxyFeedFromIntelligence, proxyRiskAssessment } from '../services/intelligenceProxy.js';

export const intelligenceRouter = Router();

intelligenceRouter.get('/feeds/:source', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const source = String(req.params.source).toUpperCase();
  const lat = Number(req.query.lat ?? 17.6868);
  const lng = Number(req.query.lng ?? 83.2185);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'Invalid lat/lng coordinates' });
    return;
  }
  const result = await proxyFeedFromIntelligence(source, lat, lng);
  res.status(result.status).json(result.data);
});

intelligenceRouter.post('/risk/assess', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const schema = z.object({
    region_code: z.string().min(2),
    region_name: z.string().min(2),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }).passthrough();

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid risk assessment request', issues: parsed.error.issues });
    return;
  }

  const result = await proxyRiskAssessment(req.body);
  res.status(result.status).json(result.data);
});

