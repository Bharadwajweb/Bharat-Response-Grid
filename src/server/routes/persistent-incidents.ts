import { Router } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { and, desc, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { auth } from '../auth';
import { auditLog, database, incidents, memberships } from '../database/postgres';
import { getDistrictsForState, getStateOrUT } from '../../data/indiaGeographyMaster';
import { fetchImd } from '../services/feeds/imd';
import { fetchCwc } from '../services/feeds/cwc';
import { fetchIncois } from '../services/feeds/incois';
import { fetchFirms } from '../services/feeds/firms';
import { fetchUsgs } from '../services/feeds/usgs';
import { fetchOpenMeteo } from '../services/feeds/open-meteo';

const boundedText = (max: number) => z.string().trim().min(1).max(max);
const createSchema = z.object({
  title: boundedText(200),
  type: z.enum(['flood', 'cyclone', 'earthquake', 'fire', 'landslide', 'drought', 'heatwave', 'other']),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  description: z.string().trim().max(5000),
  location: z.object({ state: boundedText(100), district: boundedText(100), area: boundedText(200), coordinates: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict() }).strict(),
  affectedPopulation: z.number().int().min(0).max(1000000000),
  casualties: z.number().int().min(0).max(1000000000),
}).strict().refine((v) => v.casualties <= v.affectedPopulation, { message: 'Casualties cannot exceed affected population' });
const updateSchema = z.object({ status: z.enum(['detected', 'reported', 'verified', 'assessed', 'responding', 'evacuation', 'contained', 'resolved', 'closed']) }).strict();

type Membership = typeof memberships.$inferSelect;
function inScope(m: Membership, state: string, district: string) {
  const same = (a: string | null, b: string) => a?.toLowerCase() === b.toLowerCase();
  return m.active && (m.role === 'national_admin' || (same(m.state, state) && (m.role === 'state_admin' || (m.role === 'district_admin' && same(m.district, district)))));
}
function scopeCondition(m: Membership) {
  if (m.role === 'national_admin') return undefined;
  const state = sql`lower(${incidents.state}) = lower(${m.state})`;
  return m.role === 'district_admin' ? and(state, sql`lower(${incidents.district}) = lower(${m.district})`) : state;
}

export const persistentRouter = Router();
persistentRouter.use(async (req, res, next) => {
  try {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    console.log('[v0] secure auth', req.method, req.path, 'origin:', req.get('origin') ?? 'none', 'cookie:', Boolean(req.headers.cookie), 'session:', Boolean(session?.user));
    if (!session?.user) return res.status(401).json({ status: 'error', message: 'Authentication required' });
    const [membership] = await database.select().from(memberships).where(and(eq(memberships.userId, session.user.id), eq(memberships.active, true))).limit(1);
    console.log('[v0] secure membership', session.user.email, membership?.role ?? 'none');
    if (!membership || !['national_admin', 'state_admin', 'district_admin'].includes(membership.role)) return res.status(403).json({ status: 'error', message: 'Account is not authorized' });
    res.locals.identity = { user: session.user, membership };
    next();
  } catch (error) {
    console.log('[v0] secure auth error', error);
    res.status(503).json({ status: 'error', message: 'Authorization service unavailable' });
  }
});

const feedReaders: Record<string, () => Promise<unknown>> = { imd: fetchImd, cwc: fetchCwc, incois: fetchIncois, firms: fetchFirms, usgs: fetchUsgs, 'open-meteo': () => fetchOpenMeteo() };
persistentRouter.get('/feeds/:provider', async (req, res) => {
  if (res.locals.identity.membership.role !== 'national_admin') return res.status(403).json({ status: 'error', message: 'National administrator access required' });
  if (!Object.hasOwn(feedReaders, req.params.provider)) return res.status(404).json({ status: 'error', message: 'Unknown provider' });
  res.setHeader('Cache-Control', 'no-store');
  res.json(await feedReaders[req.params.provider]());
});

persistentRouter.get('/me', (_req, res) => {
  const { user, membership } = res.locals.identity;
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: membership.role, commandLevel: membership.role === 'national_admin' ? 'national' : membership.role === 'state_admin' ? 'state' : 'district', stateAssigned: membership.state ?? undefined, districtAssigned: membership.district ?? undefined, avatarInitials: user.name.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join('').toUpperCase(), status: 'active', lastActive: 'Now' } });
});

persistentRouter.get('/incidents', async (_req, res) => {
  try {
    const rows = await database.select({ data: incidents.data }).from(incidents).where(scopeCondition(res.locals.identity.membership)).orderBy(desc(incidents.updatedAt)).limit(100);
    res.json({ status: 'success', total: rows.length, data: rows.map((row) => row.data) });
  } catch { res.status(503).json({ status: 'error', message: 'Incident storage unavailable' }); }
});

persistentRouter.get('/incidents/:id', async (req, res) => {
  try {
    const [row] = await database.select({ data: incidents.data }).from(incidents).where(and(eq(incidents.id, req.params.id), scopeCondition(res.locals.identity.membership))).limit(1);
    if (!row) return res.status(404).json({ status: 'error', message: 'Incident not found' });
    res.json({ status: 'success', data: row.data });
  } catch { res.status(503).json({ status: 'error', message: 'Incident storage unavailable' }); }
});

persistentRouter.post('/incidents', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ status: 'error', message: 'Invalid incident payload' });
  const input = parsed.data;
  const state = getStateOrUT(input.location.state);
  const district = state && getDistrictsForState(state.code).find((item) => item.name.toLowerCase() === input.location.district.toLowerCase());
  if (!state || !district) return res.status(400).json({ status: 'error', message: 'State or district is not in the verified geography catalog' });
  input.location.state = state.name;
  input.location.district = district.name;
  const identity = res.locals.identity;
  try {
    const incident = await database.transaction(async (tx) => {
      const [membership] = await tx.select().from(memberships).where(eq(memberships.userId, identity.user.id)).for('share');
      if (!membership || !inScope(membership, input.location.state, input.location.district)) return null;
      const now = new Date();
      const id = `INC-${randomUUID()}`;
      const data = { ...input, id, status: 'reported', reportedAt: now.toISOString(), updatedAt: now.toISOString(), assignedTeams: [], notes: [], timeline: [{ id: randomUUID(), status: 'reported', label: 'Incident recorded', timestamp: now.toISOString(), actor: identity.user.name }] };
      await tx.insert(incidents).values({ id, state: input.location.state, district: input.location.district, location: sql`ST_SetSRID(ST_MakePoint(${input.location.coordinates.lng}, ${input.location.coordinates.lat}), 4326)`, data, createdAt: now, updatedAt: now });
      await tx.insert(auditLog).values({ id: randomUUID(), actorUserId: identity.user.id, action: 'INCIDENT_CREATED', resourceId: id, occurredAt: now, details: { role: membership.role } });
      return data;
    });
    if (!incident) return res.status(403).json({ status: 'error', message: 'Outside assigned jurisdiction' });
    res.status(201).json({ status: 'success', data: incident });
  } catch { res.status(503).json({ status: 'error', message: 'Incident was not saved' }); }
});

persistentRouter.patch('/incidents/:id', async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ status: 'error', message: 'Invalid incident update' });
  const identity = res.locals.identity;
  try {
    const result = await database.transaction(async (tx) => {
      const [membership] = await tx.select().from(memberships).where(eq(memberships.userId, identity.user.id)).for('share');
      if (!membership?.active) return null;
      const [row] = await tx.select().from(incidents).where(and(eq(incidents.id, req.params.id), scopeCondition(membership))).for('update');
      if (!row || !inScope(membership, row.state, row.district)) return null;
      const now = new Date();
      const prior = row.data as Record<string, unknown>;
      const timeline = Array.isArray(prior.timeline) ? prior.timeline : [];
      const data = { ...prior, status: parsed.data.status, updatedAt: now.toISOString(), timeline: [{ id: randomUUID(), status: parsed.data.status, label: `Status changed to ${parsed.data.status}`, timestamp: now.toISOString(), actor: identity.user.name }, ...timeline] };
      await tx.update(incidents).set({ data, updatedAt: now }).where(eq(incidents.id, row.id));
      await tx.insert(auditLog).values({ id: randomUUID(), actorUserId: identity.user.id, action: 'INCIDENT_STATUS_CHANGED', resourceId: row.id, occurredAt: now, details: { role: membership.role, status: parsed.data.status } });
      return data;
    });
    if (!result) return res.status(404).json({ status: 'error', message: 'Incident not found' });
    res.json({ status: 'success', data: result });
  } catch { res.status(503).json({ status: 'error', message: 'Incident was not updated' }); }
});
