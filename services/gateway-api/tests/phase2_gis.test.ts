import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';

const app = createApp();

describe('BRG 2.0 Phase 2 Gateway GIS, Closures, Geofences & Evacuation Tests', () => {
  it('lists seeded road closures, geofences, and chronological timeline', async () => {
    const closures = await request(app).get('/api/gis/road-closures');
    expect(closures.status).toBe(200);
    expect(closures.body.roadClosures.length).toBeGreaterThanOrEqual(2);

    const geofences = await request(app).get('/api/gis/geofences');
    expect(geofences.status).toBe(200);
    expect(geofences.body.geofences.length).toBeGreaterThanOrEqual(2);

    const timeline = await request(app).get('/api/gis/timeline');
    expect(timeline.status).toBe(200);
    expect(timeline.body.events.length).toBeGreaterThanOrEqual(3);
  });

  it('enforces RBAC on road closure creation and clears closure properly', async () => {
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'director@ndma.gov.in', password: config.devSeedPassword });
    const adminToken = adminLogin.body.accessToken as string;

    const respLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'commandant@ndrf.gov.in', password: config.devSeedPassword });
    const responderToken = respLogin.body.accessToken as string;

    // Responder cannot verify/add official road closure
    const denied = await request(app)
      .post('/api/gis/road-closures')
      .set('Authorization', `Bearer ${responderToken}`)
      .send({
        roadName: 'NH-16 Coastal Bridge',
        state: 'Andhra Pradesh',
        district: 'Bapatla',
        reason: 'Bridge submerged',
        severity: 'critical',
        lat: 15.9,
        lng: 80.5,
      });
    expect(denied.status).toBe(403);

    // Admin creates road closure and geofence
    const created = await request(app)
      .post('/api/gis/road-closures')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roadName: 'NH-16 Coastal Bridge',
        state: 'Andhra Pradesh',
        district: 'Bapatla',
        reason: 'Bridge submerged',
        severity: 'critical',
        lat: 15.9,
        lng: 80.5,
      });
    expect(created.status).toBe(201);
    const closureId = created.body.roadClosure.id as string;

    const cleared = await request(app)
      .patch(`/api/gis/road-closures/${closureId}/clear`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(cleared.status).toBe(200);
    expect(cleared.body.roadClosure.clearedAt).toBeTruthy();

    // Evacuation routing returns UNVERIFIED when intelligence engine is offline (never claims safe)
    const routeRes = await request(app)
      .post('/api/gis/evacuation/route')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        originLat: 13.0067,
        originLng: 80.2206,
        destLat: 13.0012,
        destLng: 80.256,
        roadConditionsVerified: true,
      });
    expect(routeRes.status).toBe(503);
    expect(routeRes.body.route_verification_status).toBe('UNVERIFIED');
    expect(routeRes.body.road_conditions_verified).toBe(false);
  });
});

