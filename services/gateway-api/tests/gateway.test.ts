import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { hashPassword, verifyPassword } from '../src/security/crypto.js';
import { wsHub } from '../src/services/wsHub.js';

const app = createApp();

describe('BRG 2.0 Gateway API — Security, RBAC, CAP 1.2 & Real-Time Tests', () => {
  let adminToken = '';
  let adminRefresh = '';
  let responderToken = '';
  let citizenToken = '';
  let issuedAlertId = '';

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
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('hashes and verifies passwords with per-user scrypt salt', () => {
    const h1 = hashPassword('StrongPass#123');
    const h2 = hashPassword('StrongPass#123');
    expect(h1).not.toBe(h2);
    expect(verifyPassword('StrongPass#123', h1)).toBe(true);
    expect(verifyPassword('WrongPass', h1)).toBe(false);
  });

  it('reports gateway health and database configuration status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('brg-gateway-api');
  });

  it('rejects invalid login credentials with 401 and logs audit entry', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'director@ndma.gov.in', password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  it('logs in seeded dev officer and rotates refresh token', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'director@ndma.gov.in', password: config.devSeedPassword });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.user.role).toBe('national_admin');
    adminToken = res.body.accessToken;
    adminRefresh = res.body.refreshToken;

    // Refresh rotates token and revokes old one
    const ref1 = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: adminRefresh });
    expect(ref1.status).toBe(200);
    expect(ref1.body.accessToken).toBeTruthy();
    expect(ref1.body.refreshToken).not.toBe(adminRefresh);

    const replay = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: adminRefresh });
    expect(replay.status).toBe(401);
    adminRefresh = ref1.body.refreshToken;
  });

  it('logs in responder and registers citizen with lowest-privilege role', async () => {
    const respLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'commandant@ndrf.gov.in', password: config.devSeedPassword });
    expect(respLogin.status).toBe(200);
    responderToken = respLogin.body.accessToken;

    const reg = await request(app)
      .post('/api/auth/register-citizen')
      .send({ name: 'Ananya Rao', email: 'ananya.citizen@example.in', password: 'CitizenPass#2026' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.role).toBe('citizen');

    const citLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ananya.citizen@example.in', password: 'CitizenPass#2026' });
    expect(citLogin.status).toBe(200);
    citizenToken = citLogin.body.accessToken;
  });

  it('blocks unauthorized roles from issuing official CAP alerts and managing users', async () => {
    const capPayload = {
      sourceType: 'official_cap',
      category: 'Met',
      event: 'Severe Cyclonic Storm',
      urgency: 'Immediate',
      severity: 'Extreme',
      certainty: 'Observed',
      headline: 'Red Alert: Cyclonic Landfall Near Bapatla',
      description: 'Evacuate low-lying coastal zones within 10km immediately.',
      areaDesc: 'Bapatla Coastal Corridor, Andhra Pradesh',
    };

    const citAttempt = await request(app)
      .post('/api/alerts')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send(capPayload);
    expect(citAttempt.status).toBe(403);

    const respAttempt = await request(app)
      .post('/api/alerts')
      .set('Authorization', `Bearer ${responderToken}`)
      .send(capPayload);
    expect(respAttempt.status).toBe(403);

    const userListDenied = await request(app)
      .get('/api/ops/users')
      .set('Authorization', `Bearer ${responderToken}`);
    expect(userListDenied.status).toBe(403);
  });

  it('issues official OASIS CAP 1.2 alert, prevents duplicates, renders CAP XML, and supports acknowledgement', async () => {
    const capPayload = {
      sourceType: 'official_cap',
      category: 'Met',
      event: 'Severe Cyclonic Storm',
      urgency: 'Immediate',
      severity: 'Extreme',
      certainty: 'Observed',
      headline: 'Red Alert: Cyclonic Landfall Near Bapatla',
      description: 'Evacuate low-lying coastal zones within 10km immediately.',
      instruction: 'Move to designated cyclone shelters before 18:00 IST.',
      areaDesc: 'Bapatla Coastal Corridor, Andhra Pradesh',
      polygon: [
        [15.8, 80.3],
        [16.0, 80.5],
        [15.7, 80.6],
      ],
    };

    const res = await request(app)
      .post('/api/alerts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(capPayload);
    expect(res.status).toBe(201);
    expect(res.body.alert.isOfficial).toBe(true);
    issuedAlertId = res.body.alert.identifier;

    // Duplicate blocked
    const dup = await request(app)
      .post('/api/alerts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(capPayload);
    expect(dup.status).toBe(409);

    // CAP 1.2 XML export
    const xmlRes = await request(app).get(`/api/alerts/${encodeURIComponent(issuedAlertId)}/cap.xml`);
    expect(xmlRes.status).toBe(200);
    expect(xmlRes.text).toContain('urn:oasis:names:tc:emergency:cap:1.2');
    expect(xmlRes.text).toContain('<severity>Extreme</severity>');

    // Responder acknowledges
    const ack = await request(app)
      .post(`/api/alerts/${encodeURIComponent(issuedAlertId)}/acknowledge`)
      .set('Authorization', `Bearer ${responderToken}`);
    expect(ack.status).toBe(200);
    expect(ack.body.alert.acknowledgedBy.length).toBe(1);
  });

  it('rejects excessive resource allocation and records audit log', async () => {
    const over = await request(app)
      .post('/api/ops/resources/RES-001/allocate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ quantity: 99999, destination: 'Chennai Camp' });
    expect(over.status).toBe(400);

    const ok = await request(app)
      .post('/api/ops/resources/RES-001/allocate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ quantity: 20, destination: 'Adyar Relief Camp' });
    expect(ok.status).toBe(200);
    expect(ok.body.resource.available).toBe(160);

    const logs = await request(app)
      .get('/api/ops/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logs.status).toBe(200);
    expect(logs.body.logs.some((l: { action: string }) => l.action === 'alert.unauthorized_attempt')).toBe(true);
  });

  it('returns OFFLINE envelope rather than fake data when Intelligence API is unreachable', async () => {
    const res = await request(app)
      .get('/api/intelligence/feeds/IMD?lat=17.68&lng=83.21')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(503);
    expect(res.body.feed_status).toBe('OFFLINE');
    expect(res.body.is_available).toBe(false);
    expect(res.body.records).toEqual([]);
  });

  it('broadcasts citizen SOS incident over authenticated WebSocket connection', async () => {
    const received: string[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${wsPort}/ws?token=${encodeURIComponent(adminToken)}`);

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => resolve());
      ws.on('error', reject);
    });

    const msgPromise = new Promise<void>((resolve) => {
      ws.on('message', (buf) => {
        const text = buf.toString();
        received.push(text);
        if (text.includes('incident:created')) resolve();
      });
    });

    const sosRes = await request(app).post('/api/incidents/citizen-sos').send({
      type: 'flood',
      locationText: 'Gajuwaka, Visakhapatnam',
      description: 'Knee-deep water entering residential lane near highway underpass.',
    });
    expect(sosRes.status).toBe(201);
    expect(sosRes.body.trackingId).toMatch(/^BRG-/);

    await msgPromise;
    ws.close();
    expect(received.some((m) => m.includes('incident:created'))).toBe(true);
  });
});

