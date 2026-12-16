import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { persistAuditLogPg, persistCapAlertPg, persistIncidentPg } from '../src/store/pgQueries.js';

describe('BRG 2.0 Phase 4 Database & PostGIS Persistence Tests', () => {
  it('validates 001_initial_postgis.sql contains PostGIS extension, spatial tables, and GIST indexes', () => {
    const sqlPath = path.resolve(process.cwd(), '../../database/migrations/001_initial_postgis.sql');
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    expect(sql).toContain('CREATE EXTENSION IF NOT EXISTS postgis');
    for (const table of [
      'users',
      'refresh_tokens',
      'audit_logs',
      'incidents',
      'shelters',
      'hospitals',
      'resources',
      'road_closures',
      'geofences',
      'external_observations',
      'cap_alerts',
      'risk_assessments',
    ]) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(sql).toContain('USING GIST (geom)');
    expect(sql).toContain('USING GIST (area_geom)');
  });

  it('formats PostGIS ST_MakePoint and WKT POLYGON parameters cleanly', async () => {
    const queryMock = vi.fn().mockResolvedValue({ rows: [] });
    const fakePool = { query: queryMock } as unknown as Pool;

    await persistIncidentPg(fakePool, {
      id: 'INC-PG-1',
      title: 'Godavari Flood',
      type: 'flood',
      severity: 'high',
      status: 'verified',
      location: { state: 'AP', district: 'Eluru', area: 'Polavaram', coordinates: { lat: 17.25, lng: 81.64 } },
      description: 'Gauge above alert mark',
      affectedPopulation: 5000,
      casualties: 0,
      assignedTeams: ['TEAM-002'],
      reportedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      timeline: [],
    });
    expect(queryMock).toHaveBeenCalledTimes(1);
    const [sql1, params1] = queryMock.mock.calls[0];
    expect(sql1).toContain('ST_SetSRID(ST_MakePoint($9, $10), 4326)');
    expect(params1[8]).toBe(81.64); // lng first in PostGIS
    expect(params1[9]).toBe(17.25); // lat second

    await persistCapAlertPg(fakePool, {
      identifier: 'urn:oid:test',
      sender: 'cap@ndma.gov.in',
      sent: new Date().toISOString(),
      status: 'Actual',
      msgType: 'Alert',
      scope: 'Public',
      isOfficial: true,
      sourceType: 'official_cap',
      category: 'Met',
      event: 'Cyclone',
      urgency: 'Immediate',
      severity: 'Extreme',
      certainty: 'Observed',
      headline: 'Red Alert',
      description: 'Evacuate coast',
      areaDesc: 'Bapatla',
      polygon: [
        [15.8, 80.3],
        [16.0, 80.5],
        [15.7, 80.6],
      ],
      dedupHash: 'abc',
      expires: new Date(Date.now() + 3600_000).toISOString(),
      issuedByUserId: 'USR-1',
      acknowledgedBy: [],
    });
    const [sql2, params2] = queryMock.mock.calls[1];
    expect(sql2).toContain('ST_GeogFromText($18)');
    expect(params2[17]).toContain('POLYGON((80.3 15.8, 80.5 16, 80.6 15.7, 80.3 15.8))');

    await persistAuditLogPg(fakePool, {
      id: 'AUD-1',
      actorId: 'USR-1',
      actorEmail: 'director@ndma.gov.in',
      actorRole: 'national_admin',
      action: 'test.audit',
      resourceType: 'system',
      severity: 'info',
      details: { ok: true },
      createdAt: new Date().toISOString(),
    });
    expect(queryMock).toHaveBeenCalledTimes(3);
  });
});
