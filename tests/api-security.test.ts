import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:1/test';
process.env.BETTER_AUTH_SECRET = 'test-only-secret-not-for-real-resources';

const { app } = await import('../src/server/app');
let server: Server;
let baseUrl: string;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  const { pool } = await import('../src/server/database/postgres');
  await pool.end();
});

test('secure incident reads fail closed when the auth database is unavailable', async () => {
  for (const path of ['/api/secure/me', '/api/secure/incidents', '/api/secure/incidents/INC-example', '/api/secure/feeds/firms', '/api/secure/feeds/imd']) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 503, path);
  }
});

test('secure incident writes fail closed when the auth database is unavailable', async () => {
  for (const [method, path] of [['POST', '/api/secure/incidents'], ['PATCH', '/api/secure/incidents/INC-example']]) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { origin: baseUrl, 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, 503, `${method} ${path}`);
  }
});

test('secure mutations reject a foreign or missing origin', async () => {
  for (const origin of ['https://untrusted.example', undefined]) {
    const response = await fetch(`${baseUrl}/api/secure/incidents`, {
      method: 'POST',
      headers: { ...(origin ? { origin } : {}), 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(response.status, 403);
  }
});

test('legacy incident endpoints cannot bypass persistent authorization', async () => {
  for (const [method, path] of [['GET', '/api/incidents'], ['POST', '/api/incidents'], ['PATCH', '/api/incidents/INC-example']]) {
    const response = await fetch(`${baseUrl}${path}`, { method });
    assert.equal(response.status, 503, `${method} ${path}`);
  }
});

test('legacy data routes stay blocked with mixed case and trailing slashes', async () => {
  for (const path of ['/api/INCIDENTS/', '/api/Citizen/Reports/', '/api/GIS/ALL/', '/api/AUTH/me/']) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 503, path);
  }
});

test('disabled emergency reporting does not claim a report was received', async () => {
  for (const path of ['/api/citizen/reports', '/api/Citizen/Reports/']) {
    const response = await fetch(`${baseUrl}${path}`, { method: 'POST' });
    assert.equal(response.status, 503);
    const body = await response.json() as { message: string };
    assert.match(body.message, /No report was received/);
  }
});

test('analysis endpoints reject malformed and out-of-range inputs', async () => {
  const cases = [
    ['/api/decision/analyze', { currentHazardCoord: [91, 80] }],
    ['/api/decision/analyze', { windSpeedKmh: '125' }],
    ['/api/routes/recommend', { origin: [17, 181] }],
    ['/api/routes/recommend', { hazardRadiusKm: -1 }],
    ['/api/risk/analyze', {}],
    ['/api/risk/analyze', { disasterType: 'flood', hazardSeverity: 'high', distanceKm: 1, hazardRadiusKm: 1, populationDensityPerSqKm: 10, windSpeedKmh: 1, rainfallMm: 1, customWeights: { hazardSeverity: -2 } }],
    ['/api/research/run', { scenarioId: 'unknown' }],
    ['/api/research/benchmark', { sampleSize: 1001 }],
    ['/api/research/run', { seed: 'not-a-number' }],
    ['/api/research/run', { seed: 1, randomSeed: 2 }],
    ['/api/decision/analyze', { extraField: true }],
  ] as const;
  for (const [path, body] of cases) {
    const response = await fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, 400, `${path}: ${JSON.stringify(body)}`);
  }
});

test('valid analysis requests remain available', async () => {
  const cases = [
    ['/api/decision/analyze', { windDirectionDeg: 0 }],
    ['/api/routes/recommend', { hazardTrajectoryBearingDeg: 0 }],
    ['/api/risk/analyze', { disasterType: 'flood', hazardSeverity: 'high', distanceKm: 1, hazardRadiusKm: 5, populationDensityPerSqKm: 100, windSpeedKmh: 0, rainfallMm: 10 }],
    ['/api/research/run', { scenarioId: 'SCEN-01', seed: 42, sampleSize: 20 }],
    ['/api/research/benchmark', { scenarioKey: 'SCEN-02', randomSeed: 42, sampleSize: 20 }],
  ] as const;
  for (const [path, body] of cases) {
    const response = await fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal(response.status, 200, path);
    const result = await response.json() as { status: string };
    assert.equal(result.status, 'success');
  }
});

test('non-sensitive public simulation reads remain available', async () => {
  for (const path of ['/api/gis/states', '/api/research/scenarios']) {
    const response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 200, path);
  }
});
