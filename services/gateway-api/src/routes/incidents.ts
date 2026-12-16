import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission, type AuthenticatedRequest } from '../security/rbac.js';
import { wsHub } from '../services/wsHub.js';
import { repo } from '../store/repository.js';

export const incidentsRouter = Router();

const createIncidentSchema = z.object({
  title: z.string().min(3).max(200),
  type: z.enum(['flood', 'cyclone', 'earthquake', 'fire', 'landslide', 'drought', 'heatwave', 'tsunami', 'industrial', 'other']),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  state: z.string().min(2).max(80),
  district: z.string().min(2).max(80),
  area: z.string().min(2).max(160),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  description: z.string().min(5).max(2000),
  affectedPopulation: z.number().int().min(0).default(0),
});

const statusUpdateSchema = z.object({
  status: z.enum(['reported', 'verified', 'responding', 'contained', 'resolved']),
  note: z.string().max(500).optional(),
});

incidentsRouter.get('/', (_req, res) => {
  res.json({ incidents: repo.listIncidents() });
});

// Public citizen SOS submission (strictly sanitized, starts as 'reported')
incidentsRouter.post('/citizen-sos', (req, res) => {
  const citizenSchema = z.object({
    type: z.enum(['flood', 'cyclone', 'earthquake', 'fire', 'landslide', 'other']),
    locationText: z.string().min(2).max(160),
    description: z.string().min(5).max(1500),
    lat: z.number().min(-90).max(90).default(17.6868),
    lng: z.number().min(-180).max(180).default(83.2185),
  });

  const parsed = citizenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid SOS payload', issues: parsed.error.issues });
    return;
  }

  const id = `BRG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const created = repo.createIncident({
    id,
    title: `Citizen SOS: ${parsed.data.type.toUpperCase()} — ${parsed.data.locationText}`,
    type: parsed.data.type,
    severity: 'high',
    status: 'reported',
    location: {
      state: 'Unverified Region',
      district: parsed.data.locationText.split(',')[0].trim(),
      area: parsed.data.locationText,
      coordinates: { lat: parsed.data.lat, lng: parsed.data.lng },
    },
    description: parsed.data.description,
    affectedPopulation: 0,
    casualties: 0,
    assignedTeams: [],
    reportedBy: 'citizen_portal',
    reportedAt: now,
    updatedAt: now,
    timeline: [
      { id: 'TL-1', status: 'reported', label: 'Citizen SOS Logged (Unverified)', timestamp: now, actor: 'Citizen Portal' },
    ],
  });

  wsHub.broadcast('incident:created', created, true);
  res.status(201).json({ trackingId: id, incident: created });
});

incidentsRouter.post('/', requireAuth, requirePermission('incidents:create'), (req: AuthenticatedRequest, res) => {
  const parsed = createIncidentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid incident payload', issues: parsed.error.issues });
    return;
  }

  const now = new Date().toISOString();
  const id = `INC-${new Date().getUTCFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const created = repo.createIncident({
    id,
    title: parsed.data.title,
    type: parsed.data.type,
    severity: parsed.data.severity,
    status: 'reported',
    location: {
      state: parsed.data.state,
      district: parsed.data.district,
      area: parsed.data.area,
      coordinates: { lat: parsed.data.lat, lng: parsed.data.lng },
    },
    description: parsed.data.description,
    affectedPopulation: parsed.data.affectedPopulation,
    casualties: 0,
    assignedTeams: [],
    reportedBy: req.user!.email,
    reportedAt: now,
    updatedAt: now,
    timeline: [
      { id: 'TL-1', status: 'reported', label: 'Incident Logged', timestamp: now, actor: req.user!.email },
    ],
  });

  repo.appendAuditLog({
    actorId: req.user!.sub,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'incident.created',
    resourceType: 'incident',
    resourceId: id,
    severity: created.severity === 'critical' ? 'critical' : 'info',
    details: { title: created.title, district: created.location.district },
    ipAddress: req.ip,
  });

  wsHub.broadcast('incident:created', created, true);
  res.status(201).json({ incident: created });
});

incidentsRouter.patch('/:id/status', requireAuth, requirePermission('incidents:verify'), (req: AuthenticatedRequest, res) => {
  const parsed = statusUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update payload', issues: parsed.error.issues });
    return;
  }

  const updated = repo.updateIncidentStatus(
    String(req.params.id),
    parsed.data.status,
    req.user!.email,
    parsed.data.note,
  );
  if (!updated) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  repo.appendAuditLog({
    actorId: req.user!.sub,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'incident.status_updated',
    resourceType: 'incident',
    resourceId: updated.id,
    severity: 'info',
    details: { status: updated.status, note: parsed.data.note },
    ipAddress: req.ip,
  });

  wsHub.broadcast('incident:updated', updated, true);
  res.json({ incident: updated });
});

