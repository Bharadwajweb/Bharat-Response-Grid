import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword } from '../security/crypto.js';
import { requireAuth, requirePermission, type AuthenticatedRequest } from '../security/rbac.js';
import { wsHub } from '../services/wsHub.js';
import { repo } from '../store/repository.js';

export const operationsRouter = Router();

operationsRouter.get('/shelters', (_req, res) => {
  res.json({ shelters: repo.listShelters() });
});

operationsRouter.get('/hospitals', (_req, res) => {
  res.json({ hospitals: repo.listHospitals() });
});

operationsRouter.patch(
  '/hospitals/:id',
  requireAuth,
  requirePermission('hospitals:manage'),
  (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      availableBeds: z.number().int().min(0).optional(),
      icuBedsAvailable: z.number().int().min(0).optional(),
      oxygenStatus: z.enum(['adequate', 'low', 'critical']).optional(),
      status: z.enum(['operational', 'overloaded', 'offline']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid hospital update payload', issues: parsed.error.issues });
      return;
    }

    const updated = repo.updateHospital(String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Hospital not found' });
      return;
    }

    repo.appendAuditLog({
      actorId: req.user!.sub,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'hospital.updated',
      resourceType: 'hospital',
      resourceId: updated.id,
      severity: updated.oxygenStatus === 'critical' ? 'critical' : 'info',
      details: parsed.data,
      ipAddress: req.ip,
    });

    wsHub.broadcast('hospital:updated', updated, false);
    res.json({ hospital: updated });
  },
);

operationsRouter.patch(
  '/shelters/:id',
  requireAuth,
  requirePermission('shelters:manage'),
  (req: AuthenticatedRequest, res) => {
    const schema = z.object({ occupancy: z.number().int().min(0) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shelter occupancy payload' });
      return;
    }
    const result = repo.updateShelterOccupancy(String(req.params.id), parsed.data.occupancy);
    if (result.error) {
      res.status(result.error === 'Shelter not found' ? 404 : 400).json({ error: result.error });
      return;
    }

    repo.appendAuditLog({
      actorId: req.user!.sub,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'shelter.occupancy_updated',
      resourceType: 'shelter',
      resourceId: String(req.params.id),
      severity: 'info',
      details: parsed.data,
      ipAddress: req.ip,
    });

    wsHub.broadcast('shelter:updated', result.shelter, true);
    res.json({ shelter: result.shelter });
  },
);

operationsRouter.get('/historical', (_req, res) => {
  res.json({ events: repo.listHistoricalDisasters() });
});

operationsRouter.get('/resources', requireAuth, (_req, res) => {
  res.json({ resources: repo.listResources() });
});

operationsRouter.post(
  '/resources/:id/allocate',
  requireAuth,
  requirePermission('resources:allocate'),
  (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      quantity: z.number().int().positive(),
      destination: z.string().min(2).max(150),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid allocation request', issues: parsed.error.issues });
      return;
    }

    const result = repo.allocateResource(String(req.params.id), parsed.data.quantity);
    if (result.error) {
      res.status(result.error === 'Resource not found' ? 404 : 400).json({ error: result.error });
      return;
    }

    repo.appendAuditLog({
      actorId: req.user!.sub,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'resource.allocated',
      resourceType: 'resource',
      resourceId: String(req.params.id),
      severity: 'info',
      details: parsed.data,
      ipAddress: req.ip,
    });

    wsHub.broadcast('resource:updated', result.resource, false);
    res.json({ resource: result.resource });
  },
);

operationsRouter.get('/users', requireAuth, requirePermission('users:manage'), (_req, res) => {
  res.json({ users: repo.listUsers() });
});

operationsRouter.post('/users', requireAuth, requirePermission('users:manage'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    name: z.string().min(2).max(100),
    email: z.string().email(),
    password: z.string().min(8).max(128),
    role: z.enum([
      'national_admin',
      'state_officer',
      'district_officer',
      'responder',
      'medical_coordinator',
      'resource_manager',
      'citizen',
    ]),
    commandLevel: z.enum(['national', 'state', 'district', 'public']),
    stateAssigned: z.string().optional(),
    districtAssigned: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user payload', issues: parsed.error.issues });
    return;
  }
  if (repo.findUserByEmail(parsed.data.email)) {
    res.status(409).json({ error: 'User email already exists' });
    return;
  }

  const initials = parsed.data.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const created = repo.createUser({
    id: `USR-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    name: parsed.data.name,
    email: parsed.data.email.toLowerCase(),
    passwordHash: hashPassword(parsed.data.password),
    role: parsed.data.role,
    commandLevel: parsed.data.commandLevel,
    stateAssigned: parsed.data.stateAssigned,
    districtAssigned: parsed.data.districtAssigned,
    avatarInitials: initials || 'OP',
    status: 'active',
    lastActiveAt: new Date().toISOString(),
  });

  repo.appendAuditLog({
    actorId: req.user!.sub,
    actorEmail: req.user!.email,
    actorRole: req.user!.role,
    action: 'user.created',
    resourceType: 'user',
    resourceId: created.id,
    severity: 'warning',
    details: { role: created.role, email: created.email },
    ipAddress: req.ip,
  });

  res.status(201).json({ user: created });
});

operationsRouter.get('/audit-logs', requireAuth, requirePermission('audit:read'), (_req, res) => {
  res.json({ logs: repo.listAuditLogs(200) });
});

