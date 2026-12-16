import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission, type AuthenticatedRequest } from '../security/rbac.js';
import { proxyEvacuationRoute, proxyShelterAllocation } from '../services/intelligenceProxy.js';
import { wsHub } from '../services/wsHub.js';
import { repo } from '../store/repository.js';

export const gisRouter = Router();

const createClosureSchema = z.object({
  roadName: z.string().min(3).max(180),
  state: z.string().min(2).max(80),
  district: z.string().min(2).max(80),
  reason: z.string().min(4).max(400),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.number().positive().max(100).default(2.5),
  verified: z.boolean().default(true),
});

const createGeofenceSchema = z.object({
  name: z.string().min(3).max(180),
  hazardType: z.string().min(2).max(60),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  polygon: z.array(z.tuple([z.number(), z.number()])).min(3),
  expiresAt: z.string().optional(),
});

gisRouter.get('/road-closures', (_req, res) => {
  res.json({ roadClosures: repo.listRoadClosures(true) });
});

gisRouter.post('/road-closures', requireAuth, requirePermission('incidents:verify'), (req: AuthenticatedRequest, res) => {
  const parsed = createClosureSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid road closure payload', issues: parsed.error.issues });
    return;
  }

  const created = repo.createRoadClosure({
    id: `RC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    ...parsed.data,
    reportedAt: new Date().toISOString(),
  });

  repo.appendAuditLog({
    actorId: req.user!.sub,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'gis.road_closure_added',
    resourceType: 'road_closure',
    resourceId: created.id,
    severity: created.severity === 'critical' ? 'critical' : 'warning',
    details: { roadName: created.roadName, district: created.district },
    ipAddress: req.ip,
  });

  wsHub.broadcast('road_closure:updated', created, true);
  res.status(201).json({ roadClosure: created });
});

gisRouter.patch('/road-closures/:id/clear', requireAuth, requirePermission('incidents:verify'), (req: AuthenticatedRequest, res) => {
  const cleared = repo.clearRoadClosure(String(req.params.id));
  if (!cleared) {
    res.status(404).json({ error: 'Road closure not found' });
    return;
  }
  repo.appendAuditLog({
    actorId: req.user!.sub,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'gis.road_closure_cleared',
    resourceType: 'road_closure',
    resourceId: cleared.id,
    severity: 'info',
    details: { roadName: cleared.roadName },
    ipAddress: req.ip,
  });
  wsHub.broadcast('road_closure:updated', cleared, true);
  res.json({ roadClosure: cleared });
});

gisRouter.get('/geofences', (_req, res) => {
  res.json({ geofences: repo.listGeofences(true) });
});

gisRouter.post('/geofences', requireAuth, requirePermission('incidents:verify'), (req: AuthenticatedRequest, res) => {
  const parsed = createGeofenceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid geofence payload', issues: parsed.error.issues });
    return;
  }

  const created = repo.createGeofence({
    id: `GF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    ...parsed.data,
    active: true,
    createdAt: new Date().toISOString(),
  });

  repo.appendAuditLog({
    actorId: req.user!.sub,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'gis.geofence_created',
    resourceType: 'geofence',
    resourceId: created.id,
    severity: 'warning',
    details: { name: created.name, hazardType: created.hazardType },
    ipAddress: req.ip,
  });

  wsHub.broadcast('geofence:updated', created, true);
  res.status(201).json({ geofence: created });
});

gisRouter.get('/timeline', (_req, res) => {
  res.json({ events: repo.buildOperationalTimeline() });
});

gisRouter.post('/evacuation/route', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const schema = z.object({
    originLat: z.number().min(-90).max(90),
    originLng: z.number().min(-180).max(180),
    destLat: z.number().min(-90).max(90),
    destLng: z.number().min(-180).max(180),
    roadConditionsVerified: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid evacuation route request', issues: parsed.error.issues });
    return;
  }

  const roadClosures = repo.listRoadClosures(true).map((rc) => ({
    road_name: rc.roadName,
    lat: rc.lat,
    lng: rc.lng,
    radius_km: rc.radiusKm,
  }));
  const hazardZones = repo.listGeofences(true).map((gf) => ({
    name: gf.name,
    polygon: gf.polygon,
  }));

  const result = await proxyEvacuationRoute({
    origin_lat: parsed.data.originLat,
    origin_lng: parsed.data.originLng,
    dest_lat: parsed.data.destLat,
    dest_lng: parsed.data.destLng,
    road_closures: roadClosures,
    hazard_zones: hazardZones,
    road_conditions_verified: parsed.data.roadConditionsVerified,
  });

  res.status(result.status).json(result.data);
});

gisRouter.post('/evacuation/allocate', requireAuth, requirePermission('intelligence:read'), async (req, res) => {
  const schema = z.object({
    originLat: z.number().min(-90).max(90),
    originLng: z.number().min(-180).max(180),
    evacueeDemand: z.number().int().positive().default(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid shelter allocation request', issues: parsed.error.issues });
    return;
  }

  const hazardZones = repo.listGeofences(true).map((gf) => ({
    name: gf.name,
    polygon: gf.polygon,
  }));

  const result = await proxyShelterAllocation({
    origin_lat: parsed.data.originLat,
    origin_lng: parsed.data.originLng,
    evacuee_demand: parsed.data.evacueeDemand,
    shelters: repo.listShelters(),
    hospitals: repo.listHospitals(),
    hazard_zones: hazardZones,
  });

  res.status(result.status).json(result.data);
});

