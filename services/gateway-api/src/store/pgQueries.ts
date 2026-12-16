import type { Pool } from 'pg';
import type { AuditLogRecord, CapAlertRecord, IncidentRecord } from '../types.js';

/**
 * PostGIS-ready SQL persistence queries executed when PostgreSQL Pool is connected.
 * Matches database/migrations/001_initial_postgis.sql.
 */
export async function persistIncidentPg(pool: Pool, inc: IncidentRecord): Promise<void> {
  await pool.query(
    `INSERT INTO incidents (
      id, title, disaster_type, severity, status, state, district, area,
      geom, affected_population, casualties, description, reported_by,
      assigned_teams, timeline, reported_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      ST_SetSRID(ST_MakePoint($9, $10), 4326)::geography,
      $11, $12, $13, $14, $15::jsonb, $16::jsonb, $17, $18
    )
    ON CONFLICT (id) DO UPDATE SET
      status = EXCLUDED.status,
      timeline = EXCLUDED.timeline,
      updated_at = EXCLUDED.updated_at`,
    [
      inc.id,
      inc.title,
      inc.type,
      inc.severity,
      inc.status,
      inc.location.state,
      inc.location.district,
      inc.location.area,
      inc.location.coordinates.lng,
      inc.location.coordinates.lat,
      inc.affectedPopulation,
      inc.casualties,
      inc.description,
      inc.reportedBy ?? null,
      JSON.stringify(inc.assignedTeams),
      JSON.stringify(inc.timeline),
      inc.reportedAt,
      inc.updatedAt,
    ],
  );
}

export async function persistCapAlertPg(pool: Pool, alert: CapAlertRecord): Promise<void> {
  const polygonWkt =
    alert.polygon && alert.polygon.length >= 3
      ? `POLYGON((${[...alert.polygon, alert.polygon[0]].map(([lat, lng]) => `${lng} ${lat}`).join(', ')}))`
      : null;

  await pool.query(
    `INSERT INTO cap_alerts (
      identifier, sender, sent, status, msg_type, scope, is_official, source_type,
      category, event, urgency, severity, certainty, headline, description, instruction,
      area_desc, area_polygon, dedup_hash, expires, verified_by, acknowledged_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, $12, $13, $14, $15, $16,
      $17, CASE WHEN $18::text IS NULL THEN NULL ELSE ST_GeogFromText($18) END,
      $19, $20, $21, $22::jsonb
    )
    ON CONFLICT (identifier) DO UPDATE SET
      acknowledged_by = EXCLUDED.acknowledged_by`,
    [
      alert.identifier,
      alert.sender,
      alert.sent,
      alert.status,
      alert.msgType,
      alert.scope,
      alert.isOfficial,
      alert.sourceType,
      alert.category,
      alert.event,
      alert.urgency,
      alert.severity,
      alert.certainty,
      alert.headline,
      alert.description,
      alert.instruction ?? null,
      alert.areaDesc,
      polygonWkt,
      alert.dedupHash,
      alert.expires,
      alert.verifiedBy ?? null,
      JSON.stringify(alert.acknowledgedBy),
    ],
  );
}

export async function persistAuditLogPg(pool: Pool, entry: AuditLogRecord): Promise<void> {
  await pool.query(
    `INSERT INTO audit_logs (
      actor_id, actor_email, actor_role, action, resource_type, resource_id, severity, details, ip_address, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)`,
    [
      entry.actorId,
      entry.actorEmail,
      entry.actorRole,
      entry.action,
      entry.resourceType,
      entry.resourceId ?? null,
      entry.severity,
      JSON.stringify(entry.details),
      entry.ipAddress ?? null,
      entry.createdAt,
    ],
  );
}
