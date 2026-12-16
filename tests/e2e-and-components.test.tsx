import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import '../src/i18n/index.ts';
import { createApp } from '../services/gateway-api/src/app.ts';
import { config } from '../services/gateway-api/src/config.ts';
import { wsHub } from '../services/gateway-api/src/services/wsHub.ts';
import { CitizenPortalPage } from '../src/pages/CitizenPortalPage.tsx';
import { HazardIntelligencePage } from '../src/pages/HazardIntelligencePage.tsx';
import { LiveIntelligencePage } from '../src/pages/LiveIntelligencePage.tsx';
import { LoginPage } from '../src/pages/LoginPage.tsx';
import { MedicalResponsePage } from '../src/pages/MedicalResponsePage.tsx';
import { RiskIntelligencePage } from '../src/pages/RiskIntelligencePage.tsx';
import { SecurityAuditPage } from '../src/pages/SecurityAuditPage.tsx';
import { SystemHealthPage } from '../src/pages/SystemHealthPage.tsx';

test('Frontend components render cleanly without hardcoded demo passwords or fake predictions', () => {
  const loginHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(LoginPage)),
  );
  assert.ok(loginHtml.includes('RBAC JWT AUTH'));
  assert.ok(!loginHtml.includes("password: 'admin'"));

  const citizenHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(CitizenPortalPage)),
  );
  assert.ok(citizenHtml.includes('112'));

  const liveHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(LiveIntelligencePage)),
  );
  assert.ok(liveHtml.includes('Open-Meteo Weather'));
  assert.ok(liveHtml.includes('USGS Earthquake Feed'));

  const hazardHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/hazards/earthquake'] },
      React.createElement(HazardIntelligencePage),
    ),
  );
  assert.ok(hazardHtml.includes('Flood Intelligence'));
  assert.ok(hazardHtml.includes('Earthquake Monitoring'));

  const riskHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(RiskIntelligencePage)),
  );
  assert.ok(riskHtml.includes('Explainable AI Risk Engine'));
  assert.ok(riskHtml.includes('Not a scientifically validated probability forecast'));

  const medHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(MedicalResponsePage)),
  );
  assert.ok(medHtml.includes('King George Hospital'));

  const sysHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(SystemHealthPage)),
  );
  assert.ok(sysHtml.includes('Offline Emergency Operations Snapshot'));

  const auditHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(SecurityAuditPage)),
  );
  for (const role of [
    'national_admin',
    'state_officer',
    'district_officer',
    'responder',
    'medical_coordinator',
    'resource_manager',
    'citizen',
  ]) {
    assert.ok(auditHtml.includes(role), `Expected role ${role} in SecurityAuditPage`);
  }
});

test('End-to-End operational workflow across Gateway HTTP + WebSocket', async () => {
  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  try {
    // 1. Admin login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'director@ndma.gov.in', password: config.devSeedPassword }),
    });
    assert.equal(loginRes.status, 200);
    const { accessToken } = (await loginRes.json()) as { accessToken: string };

    // 2. Authenticated WebSocket connect
    const ws = new WebSocket(`${wsUrl}?token=${encodeURIComponent(accessToken)}`);
    const wsEvents: string[] = [];
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
    });
    const gotIncidentUpdate = new Promise<void>((resolve) => {
      ws.addEventListener('message', (ev) => {
        const s = String(ev.data);
        wsEvents.push(s);
        if (s.includes('incident:updated')) resolve();
      });
    });

    // 3. Citizen SOS submission
    const sosRes = await fetch(`${baseUrl}/api/incidents/citizen-sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'flood',
        locationText: 'Adyar Bridge, Chennai',
        description: 'Water rising rapidly near bridge approach',
      }),
    });
    assert.equal(sosRes.status, 201);
    const { trackingId } = (await sosRes.json()) as { trackingId: string };

    // 4. Admin verifies & transitions incident to responding
    const patchRes = await fetch(`${baseUrl}/api/incidents/${trackingId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ status: 'responding', note: 'NDRF boat team dispatched' }),
    });
    assert.equal(patchRes.status, 200);
    await gotIncidentUpdate;
    ws.close();

    // 5. Issue CAP 1.2 Alert & verify Audit Trail
    const alertRes = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        sourceType: 'official_cap',
        category: 'Met',
        event: 'Urban Flash Flood',
        urgency: 'Immediate',
        severity: 'Severe',
        certainty: 'Observed',
        headline: 'E2E Flash Flood Warning — Adyar',
        description: 'Avoid low-lying Adyar Causeway corridor.',
        areaDesc: 'Adyar, Chennai',
      }),
    });
    assert.equal(alertRes.status, 201);

    const auditRes = await fetch(`${baseUrl}/api/ops/audit-logs`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    assert.equal(auditRes.status, 200);
    const { logs } = (await auditRes.json()) as { logs: { action: string }[] };
    assert.ok(logs.some((l) => l.action === 'incident.status_updated'));
    assert.ok(logs.some((l) => l.action === 'alert.issued'));
    assert.ok(wsEvents.some((e) => e.includes('incident:created')));
    assert.ok(wsEvents.some((e) => e.includes('incident:updated')));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
