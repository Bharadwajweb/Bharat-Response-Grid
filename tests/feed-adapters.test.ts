import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFeed } from '../src/server/services/feeds/cache';
import { fetchUsgs } from '../src/server/services/feeds/usgs';
import { fetchOpenMeteo } from '../src/server/services/feeds/open-meteo';
import { fetchFirms } from '../src/server/services/feeds/firms';
import { fetchCwc } from '../src/server/services/feeds/cwc';
import { fetchIncois } from '../src/server/services/feeds/incois';
import { fetchImd } from '../src/server/services/feeds/imd';

test('cache coalesces requests and reports fresh, cached, stale and unavailable states', async () => {
  let calls = 0;
  let failing = false;
  const feed = createFeed({ provider: 'test', product: 'test', sourceUrl: 'https://example.test', ttlMs: 15, maxDataAgeMs: 60_000, async load() { calls++; await new Promise((resolve) => setTimeout(resolve, 2)); if (failing) throw Error('offline'); return { data: [1], dataTime: new Date().toISOString() }; } });
  const [first, concurrent] = await Promise.all([feed(), feed()]);
  assert.equal(calls, 1);
  assert.equal(first.provenance.freshness, 'fresh');
  assert.deepEqual(first.data, concurrent.data);
  assert.equal((await feed()).provenance.delivery, 'cache');
  await new Promise((resolve) => setTimeout(resolve, 25));
  failing = true;
  const stale = await feed();
  assert.equal(stale.provenance.freshness, 'stale');
  assert.deepEqual(stale.data, [1]);
  await feed();
  assert.equal(calls, 2);
  const unavailable = createFeed({ provider: 'test', product: 'test', sourceUrl: 'https://example.test', ttlMs: 1, maxDataAgeMs: 1, async load() { throw Error('offline'); } });
  assert.equal((await unavailable()).provenance.freshness, 'unavailable');
  assert.equal((await unavailable()).data, null);
});

test('USGS validates and converts an official GeoJSON feed', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ type: 'FeatureCollection', metadata: { generated: Date.now() }, features: [{ id: 'us-test', geometry: { coordinates: [80, 20, 10] }, properties: { mag: 4.2, time: Date.now(), place: 'Test', tsunami: 0, url: 'https://earthquake.usgs.gov/test' } }, { id: 'invalid', geometry: null }] }));
  try { const result = await fetchUsgs(); assert.equal(result.data?.length, 1); assert.equal(result.data?.[0].id, 'us-test'); assert.equal(result.provenance.freshness, 'fresh'); } finally { globalThis.fetch = original; }
});

test('Open-Meteo sums the previous 24 hourly precipitation values', async () => {
  const original = globalThis.fetch;
  const times = Array.from({ length: 48 }, (_, index) => new Date(Date.UTC(2026, 0, 1, index)).toISOString().slice(0, 16));
  const currentTime = times[24];
  globalThis.fetch = async () => new Response(JSON.stringify({ current: { time: currentTime, temperature_2m: 25, relative_humidity_2m: 70, weather_code: 2, surface_pressure: 1000, wind_speed_10m: 12, wind_gusts_10m: 20 }, hourly: { time: times, temperature_2m: times.map(() => 25), precipitation: times.map(() => 1), wind_speed_10m: times.map(() => 12) }, daily: { time: ['2026-01-01', '2026-01-02'], temperature_2m_max: [30,30], temperature_2m_min: [20,20], precipitation_sum: [24,24] } }));
  try { const result = await fetchOpenMeteo('chennai'); assert.equal(result.data?.current.rainfall24h, 24); assert.equal(result.data?.hourly.time[0], currentTime); assert.equal(result.provenance.freshness, 'stale'); } finally { globalThis.fetch = original; }
});

test('FIRMS key stays out of provenance and CSV detections are parsed', async () => {
  const original = globalThis.fetch;
  const oldKey = process.env.FIRMS_MAP_KEY;
  process.env.FIRMS_MAP_KEY = '12345678901234567890123456789012';
  globalThis.fetch = async () => new Response('latitude,longitude,acq_date,acq_time\n20,80,2026-01-01,30\n');
  try { const result = await fetchFirms(); assert.equal(result.data?.length, 1); assert.equal(result.provenance.dataTime, '2026-01-01T00:30:00.000Z'); assert.ok(!JSON.stringify(result).includes(process.env.FIRMS_MAP_KEY)); } finally { globalThis.fetch = original; if (oldKey === undefined) delete process.env.FIRMS_MAP_KEY; else process.env.FIRMS_MAP_KEY = oldKey; }
});

test('unconfigured government sources do not fabricate observations', async () => {
  const [cwc, incois] = await Promise.all([fetchCwc(), fetchIncois()]);
  assert.equal(cwc.provenance.freshness, 'unavailable');
  assert.equal(incois.data, null);
  if (!process.env.IMD_API_KEY) assert.equal((await fetchImd()).provenance.freshness, 'unavailable');
});
