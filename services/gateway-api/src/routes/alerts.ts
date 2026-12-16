import { Router } from 'express';
import { z } from 'zod';
import { hasPermission, requireAuth, requirePermission, type AuthenticatedRequest } from '../security/rbac.js';
import { buildCapAlertRecord, computeAlertDedupHash, renderCap12Xml } from '../services/capAlerts.js';
import { wsHub } from '../services/wsHub.js';
import { repo } from '../store/repository.js';

export const alertsRouter = Router();

const createCapAlertSchema = z.object({
  status: z.enum(['Actual', 'Exercise', 'System', 'Test', 'Draft']).default('Actual'),
  msgType: z.enum(['Alert', 'Update', 'Cancel', 'Ack', 'Error']).default('Alert'),
  scope: z.enum(['Public', 'Restricted', 'Private']).default('Public'),
  sourceType: z.enum(['official_cap', 'platform_analytical']),
  category: z.enum(['Geo', 'Met', 'Safety', 'Rescue', 'Fire', 'Health', 'Env', 'Infra', 'Other']),
  event: z.string().min(2).max(120),
  urgency: z.enum(['Immediate', 'Expected', 'Future', 'Past', 'Unknown']),
  severity: z.enum(['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown']),
  certainty: z.enum(['Observed', 'Likely', 'Possible', 'Unlikely', 'Unknown']),
  headline: z.string().min(5).max(200),
  description: z.string().min(10).max(2000),
  instruction: z.string().max(1000).optional(),
  areaDesc: z.string().min(2).max(200),
  polygon: z.array(z.tuple([z.number(), z.number()])).optional(),
  expiresInMinutes: z.number().int().min(5).max(10080).default(360),
});

alertsRouter.get('/', (_req, res) => {
  res.json({ alerts: repo.listCapAlerts() });
});

alertsRouter.get('/:id/cap.xml', (req, res) => {
  const alert = repo.getCapAlert(String(req.params.id));
  if (!alert) {
    res.status(404).json({ error: 'CAP alert not found' });
    return;
  }
  res.type('application/xml').send(renderCap12Xml(alert));
});

alertsRouter.post('/', requireAuth, (req: AuthenticatedRequest, res) => {
  const parsed = createCapAlertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid CAP 1.2 alert payload', issues: parsed.error.issues });
    return;
  }

  const user = req.user!;
  const isOfficial = parsed.data.sourceType === 'official_cap';

  // Strict server-side authorization: ONLY authorized command officers may issue official CAP warnings
  const neededPermission = isOfficial ? 'alerts:issue_official' : 'alerts:issue_analytical';
  if (!hasPermission(user.role, neededPermission)) {
    repo.appendAuditLog({
      actorId: user.sub,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'alert.unauthorized_attempt',
      resourceType: 'cap_alert',
      severity: 'critical',
      details: { sourceType: parsed.data.sourceType, event: parsed.data.event },
      ipAddress: req.ip,
    });
    res.status(403).json({
      error: isOfficial
        ? 'Forbidden: only authorized national/state/district officers may issue official CAP alerts'
        : 'Forbidden: insufficient permissions to issue analytical notifications',
    });
    return;
  }

  // Duplicate detection on active alerts
  const dedupHash = computeAlertDedupHash(parsed.data);
  const duplicate = repo.findCapAlertByDedupHash(dedupHash);
  if (duplicate) {
    res.status(409).json({
      error: 'Duplicate active CAP alert detected',
      existingIdentifier: duplicate.identifier,
    });
    return;
  }

  const alert = buildCapAlertRecord({
    ...parsed.data,
    sender: isOfficial ? `cap-authority.${user.commandLevel}@ndma.gov.in` : 'brg-analytical-engine@system.local',
    isOfficial,
    issuedByUserId: user.sub,
    verifiedBy: isOfficial ? user.email : undefined,
  });

  repo.saveCapAlert(alert);
  repo.appendAuditLog({
    actorId: user.sub,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'alert.issued',
    resourceType: 'cap_alert',
    resourceId: alert.identifier,
    severity: alert.severity === 'Extreme' ? 'critical' : 'warning',
    details: { isOfficial, event: alert.event, areaDesc: alert.areaDesc },
    ipAddress: req.ip,
  });

  wsHub.broadcast('cap_alert:issued', alert, alert.scope === 'Public');
  res.status(201).json({ alert });
});

alertsRouter.post('/:id/acknowledge', requireAuth, requirePermission('alerts:acknowledge'), (req: AuthenticatedRequest, res) => {
  const alert = repo.getCapAlert(String(req.params.id));
  if (!alert) {
    res.status(404).json({ error: 'CAP alert not found' });
    return;
  }

  const user = req.user!;
  if (!alert.acknowledgedBy.some((a) => a.userId === user.sub)) {
    alert.acknowledgedBy.push({
      userId: user.sub,
      userName: user.email,
      acknowledgedAt: new Date().toISOString(),
    });
  }

  repo.appendAuditLog({
    actorId: user.sub,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'alert.acknowledged',
    resourceType: 'cap_alert',
    resourceId: alert.identifier,
    severity: 'info',
    details: {},
    ipAddress: req.ip,
  });

  wsHub.broadcast('cap_alert:acknowledged', { identifier: alert.identifier, acknowledgedBy: alert.acknowledgedBy }, false);
  res.json({ alert });
});

