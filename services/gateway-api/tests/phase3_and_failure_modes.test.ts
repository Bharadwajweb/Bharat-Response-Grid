import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { wsHub } from '../src/services/wsHub.js';

const app = createApp();

describe('BRG 2.0 Phase 3 & Failure-Mode / Security Verification', () => {
  let medicalToken = '';
  let resourceToken = '';
  let citizenToken = '';
  let server: http.Server;
  let wsPort = 0;

  beforeAll(async () => {
    server = http.createServer(app);
    wsHub.attach(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') wsPort = addr.port;
        resolve();
      });
    });

    const medLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'medical@ndma.gov.in', password: config.devSeedPassword });
    medicalToken = medLogin.body.accessToken;

    const resLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'logistics@ndma.gov.in', password: config.devSeedPassword });
    resourceToken = resLogin.body.accessToken;

    await request(app)
      .post('/api/auth/register-citizen')
      .send({ name: 'Test Citizen', email: 'phase3.citizen@example.in', password: 'CitizenPass#2026' });
    const citLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'phase3.citizen@example.in', password: 'CitizenPass#2026' });
    citizenToken = citLogin.body.accessToken;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('allows medical_coordinator to update hospital capacity and blocks unauthorized roles', async () => {
    const deniedRes = await request(app)
      .patch('/api/ops/hospitals/HOSP-001')
      .set('Authorization', `Bearer ${resourceToken}`)
      .send({ availableBeds: 120 });
    expect(deniedRes.status).toBe(403);

    const deniedCit = await request(app)
      .patch('/api/ops/hospitals/HOSP-001')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({ availableBeds: 120 });
    expect(deniedCit.status).toBe(403);

    const ok = await request(app)
      .patch('/api/ops/hospitals/HOSP-001')
      .set('Authorization', `Bearer ${medicalToken}`)
      .send({ availableBeds: 95, icuBedsAvailable: 8, oxygenStatus: 'low' });
    expect(ok.status).toBe(200);
    expect(ok.body.hospital.availableBeds).toBe(95);
    expect(ok.body.hospital.oxygenStatus).toBe('low');
  });

  it('rejects shelter occupancy exceeding capacity', async () => {
    const bad = await request(app)
      .patch('/api/ops/shelters/SH-001')
      .set('Authorization', `Bearer ${resourceToken}`)
      .send({ occupancy: 999999 });
    expect(bad.status).toBe(400);

    const ok = await request(app)
      .patch('/api/ops/shelters/SH-001')
      .set('Authorization', `Bearer ${resourceToken}`)
      .send({ occupancy: 750 });
    expect(ok.status).toBe(200);
    expect(ok.body.shelter.occupancy).toBe(750);
  });

  it('returns historical disaster events and explicit OFFLINE when Intelligence API is unreachable', async () => {
    const hist = await request(app).get('/api/ops/historical');
    expect(hist.status).toBe(200);
    expect(hist.body.events.length).toBeGreaterThanOrEqual(5);

    const ig = await request(app)
      .post('/api/intelligence/impact-graph')
      .set('Authorization', `Bearer ${medicalToken}`)
      .send({});
    expect(ig.status).toBe(503);
    expect(ig.body.feed_status).toBe('OFFLINE');

    const bn = await request(app)
      .post('/api/intelligence/bottlenecks')
      .set('Authorization', `Bearer ${resourceToken}`)
      .send({});
    expect(bn.status).toBe(503);
    expect(bn.body.feed_status).toBe('OFFLINE');
  });

  it('denies invalid CORS origin and invalid WebSocket JWT token (4401)', async () => {
    const corsDenied = await request(app)
      .get('/health')
      .set('Origin', 'https://evil-untrusted-origin.example');
    expect(corsDenied.status).toBe(403);

    const closeCode = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${wsPort}/ws?token=invalid.jwt.token`);
      ws.on('close', (code) => resolve(code));
    });
    expect(closeCode).toBe(4401);
  });
});

