import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../security/rbac.js';
import {
  proxyFeedFromIntelligence,
  proxyIntelligencePost,
  proxyRiskAssessment,
} from '../services/intelligenceProxy.js';
import { repo } from '../store/repository.js';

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

intelligenceRouter.post('/impact-graph', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const hazards = (req.body?.hazards as unknown[]) ?? repo.listIncidents().map((i) => ({
    id: i.id,
    title: i.title,
    severity: i.severity,
    lat: i.location.coordinates.lat,
    lng: i.location.coordinates.lng,
    radius_km: 25,
  }));
  const result = await proxyIntelligencePost(
    '/api/v1/intelligence/impact-graph',
    {
      hazards,
      shelters: repo.listShelters(),
      hospitals: repo.listHospitals(),
      road_closures: repo.listRoadClosures(true),
      resources: repo.listResources(),
    },
    'Disaster Impact Graph service offline',
  );
  res.status(result.status).json(result.data);
});

intelligenceRouter.post('/bottlenecks', requireAuth, requirePermission('intelligence:read'), async (_req, res) => {
  const result = await proxyIntelligencePost(
    '/api/v1/intelligence/bottlenecks',
    {
      incidents: repo.listIncidents(),
      resources: repo.listResources(),
      shelters: repo.listShelters(),
      hospitals: repo.listHospitals(),
    },
    'Resource Bottleneck Detection service offline',
  );
  res.status(result.status).json(result.data);
});

intelligenceRouter.post('/fusion', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const result = await proxyIntelligencePost('/api/v1/intelligence/fusion', req.body, 'Multi-Hazard Fusion engine offline');
  res.status(result.status).json(result.data);
});

intelligenceRouter.post('/digital-twin', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const result = await proxyIntelligencePost('/api/v1/simulation/digital-twin', req.body, 'Digital Twin Simulation engine offline');
  res.status(result.status).json(result.data);
});

intelligenceRouter.post('/anomalies/detect', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const result = await proxyIntelligencePost('/api/v1/anomalies/detect', req.body, 'Anomaly Detection engine offline');
  res.status(result.status).json(result.data);
});

intelligenceRouter.post('/hazards/:hazardType/analyze', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const hType = String(req.params.hazardType).toLowerCase();
  if (!['flood', 'cyclone', 'earthquake', 'fire'].includes(hType)) {
    res.status(400).json({ error: 'Unsupported hazard type' });
    return;
  }
  const result = await proxyIntelligencePost(`/api/v1/hazards/${hType}/analyze`, req.body, `${hType} intelligence engine offline`);
  res.status(result.status).json(result.data);
});

