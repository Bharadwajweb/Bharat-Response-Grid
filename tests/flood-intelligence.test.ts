import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';
import {
  computeDataConfidence,
  computeDischargeAnalysis,
  computeRainfallAnalysis,
  compareHistoricalEvents,
  estimateFloodExposure,
  exposureFractionForScore,
  imdRainfallCategory,
  scoreFloodRisk,
  scoreFloodScenario,
} from '../src/server/services/floodEngine';
import { parseOpenMeteoDischarge, parseOpenMeteoElevation, parseOpenMeteoRainfall } from '../src/server/services/feeds/flood';
import { FLOOD_STATIONS } from '../src/data/floodStations';

const HOUR_MS = 60 * 60 * 1000;
const NOW = new Date('2026-07-15T12:30:00+05:30');
const CURSOR_TS = Date.parse('2026-07-15T12:00:00+05:30');

function istLocal(ts: number): string {
  return new Date(ts + 5.5 * HOUR_MS).toISOString().slice(0, 16);
}

function buildRainfallSeries() {
  const time: string[] = [];
  const precipitation: number[] = [];
  const firstTs = CURSOR_TS - 192 * HOUR_MS;
  for (let i = 0; i < 240; i++) {
    const ts = firstTs + i * HOUR_MS;
    time.push(new Date(ts).toISOString());
    precipitation.push(0);
  }
  // Observed indices 0..191 (index 191 = cursor - 1h); forecast indices 192..239.
  precipitation[100] = 100; // inside 7d, outside 72h
  precipitation[160] = 30; // inside 72h, outside 24h
  precipitation[181] = 2; // inside 24h
  precipitation[187] = 5; // inside 24h
  precipitation[190] = 10; // inside 24h
  precipitation[192] = 4; // forecast hour 1
  precipitation[195] = 6; // forecast hour 4
  precipitation[200] = 2; // forecast hour 9
  precipitation[216] = 50; // outside the next-24h forecast window
  return { time, precipitation };
}

test('IMD 24-hour rainfall categories follow standard thresholds', () => {
  assert.equal(imdRainfallCategory(0), 'No rain');
  assert.equal(imdRainfallCategory(5), 'Light rain');
  assert.equal(imdRainfallCategory(30), 'Moderate rain');
  assert.equal(imdRainfallCategory(100), 'Heavy rain');
  assert.equal(imdRainfallCategory(150), 'Very heavy rain');
  assert.equal(imdRainfallCategory(250), 'Extremely heavy rain');
});

test('rainfall accumulation separates observed hours from forecast hours', () => {
  const metrics = computeRainfallAnalysis(buildRainfallSeries(), NOW);
  assert.equal(metrics.last24hMm, 17);
  assert.equal(metrics.last72hMm, 47);
  assert.equal(metrics.last7dMm, 147);
  assert.equal(metrics.forecast24hMm, 12);
  assert.equal(metrics.peakHourlyMm, 10);
  assert.equal(metrics.wetHours, 3);
  assert.equal(metrics.imdCategory, 'Moderate rain');
  assert.equal(metrics.hourly.length, 72);
  assert.equal(metrics.hourly.filter((point) => point.forecast).length, 24);
  assert.equal(metrics.hourly[metrics.hourly.length - 1].forecast, true);
  assert.ok(metrics.daily.some((day) => day.forecast));
  assert.throws(() => computeRainfallAnalysis({ time: buildRainfallSeries().time.slice(0, 10), precipitation: buildRainfallSeries().precipitation.slice(0, 10) }, NOW));
});

test('Open-Meteo rainfall parser validates structure and converts IST local hours to ISO', () => {
  const series = buildRainfallSeries();
  const json = { hourly: { time: series.time.map((iso) => istLocal(Date.parse(iso))), precipitation: series.precipitation } };
  const parsed = parseOpenMeteoRainfall(json, NOW);
  assert.equal(parsed.time.length, 240);
  assert.equal(parsed.dataTime, new Date(CURSOR_TS).toISOString());
  assert.equal(parsed.time[0], new Date(CURSOR_TS - 192 * HOUR_MS).toISOString());
  assert.throws(() => parseOpenMeteoRainfall({ hourly: { time: json.hourly.time.slice(0, 50), precipitation: json.hourly.precipitation.slice(0, 50) } }, NOW));
  const negative = { hourly: { time: json.hourly.time, precipitation: json.hourly.precipitation.map((value, index) => (index === 5 ? -1 : value)) } };
  assert.throws(() => parseOpenMeteoRainfall(negative, NOW));
});

test('discharge analysis computes anomaly, trend and forecast peak against the 7-day mean', () => {
  const time = Array.from({ length: 14 }, (_, index) => `2026-07-${String(8 + index).padStart(2, '0')}`);
  const discharge = [100, 100, 100, 100, 100, 100, 100, 150, 160, 170, 200, 180, 170, 160];
  const metrics = computeDischargeAnalysis({ time, discharge }, NOW);
  assert.equal(metrics.currentM3s, 150);
  assert.equal(metrics.mean7dM3s, 100);
  assert.equal(metrics.max7dM3s, 100);
  assert.equal(metrics.anomalyRatio, 1.5);
  assert.equal(metrics.trend, 'rising');
  assert.equal(metrics.forecastPeakM3s, 200);
  assert.equal(metrics.forecastPeakTime, '2026-07-18');
  assert.equal(metrics.forecastPeakRatio, 2);
  assert.equal(metrics.series.filter((point) => point.forecast).length, 7);
  assert.equal(metrics.series[0].forecast, false);
});

test('Open-Meteo discharge and elevation parsers reject malformed payloads', () => {
  const time = Array.from({ length: 14 }, (_, index) => `2026-07-${String(8 + index).padStart(2, '0')}`);
  const parsed = parseOpenMeteoDischarge({ daily: { time, river_discharge: time.map((_, index) => 100 + index) } }, NOW);
  assert.equal(parsed.time.length, 14);
  assert.equal(parsed.dataTime, '2026-07-15T00:00:00+05:30');
  assert.throws(() => parseOpenMeteoDischarge({ daily: { time, river_discharge: [1, 2] } }, NOW));
  assert.throws(() => parseOpenMeteoDischarge({ daily: { time, river_discharge: time.map(() => -5) } }, NOW));
  assert.deepEqual(parseOpenMeteoElevation({ elevation: [53.4] }), { elevationM: 53, dataTime: null });
  assert.throws(() => parseOpenMeteoElevation({ elevation: ['high'] }));
  assert.throws(() => parseOpenMeteoElevation({}));
});

test('explainable risk scoring weights factors, re-normalises missing inputs and never scores zero risk without hazard data', () => {
  const base = {
    rainfall: { last24hMm: 17, last72hMm: 47, forecast24hMm: 12, imdCategory: 'Moderate rain' },
    discharge: { currentM3s: 150, mean7dM3s: 100, anomalyRatio: 1.5, forecastPeakM3s: 200, forecastPeakTime: '2026-07-18', forecastPeakRatio: 2 },
    elevationM: 100,
    populationDensityPerSqKm: 3000,
    drainageCapacity: 0.4,
  };
  const full = scoreFloodRisk(base);
  assert.equal(full.score, 44.8);
  assert.equal(full.level, 'moderate');
  assert.equal(full.missingInputs.length, 0);
  assert.equal(full.weightsNormalised, false);
  assert.equal(full.factors.length, 5);
  const factorSum = full.factors.reduce((sum, factor) => sum + (factor.weightedScore ?? 0), 0);
  assert.ok(Math.abs(factorSum - 44.8) <= 0.3, `factor points ${factorSum} should sum to score`);
  assert.ok(full.factors.every((factor) => factor.explanation.length > 20));

  const withoutDischarge = scoreFloodRisk({ ...base, discharge: null });
  assert.equal(withoutDischarge.missingInputs.includes('River discharge anomaly'), true);
  assert.equal(withoutDischarge.weightsNormalised, true);
  assert.ok(typeof withoutDischarge.score === 'number');
  const effectiveTotal = withoutDischarge.factors.reduce((sum, factor) => sum + (factor.effectiveWeight ?? 0), 0);
  assert.ok(Math.abs(effectiveTotal - 1) < 0.02);

  const noHazard = scoreFloodRisk({ ...base, rainfall: null, discharge: null });
  assert.equal(noHazard.score, null);
  assert.equal(noHazard.level, 'unknown');
  assert.equal(noHazard.label, 'UNKNOWN');
  assert.match(noHazard.summary, /No risk score is issued/);
});

test('exposure estimation increases monotonically with risk score and caps at the floodplain population', () => {
  const station = { districtPopulation: 1_000_000, floodplainShare: 0.4, floodProneAreaSqKm: 500 };
  const low = estimateFloodExposure(station, 20, 'Moderate');
  const high = estimateFloodExposure(station, 80, 'Moderate');
  assert.equal(low.floodplainPopulation, 400000);
  assert.equal(low.exposureFraction, 0.08);
  assert.equal(low.exposedPopulation, 32000);
  assert.equal(high.exposureFraction, 0.58);
  assert.equal(high.exposedAreaSqKm, 290);
  assert.ok(high.exposedPopulation > low.exposedPopulation);
  const none = estimateFloodExposure(station, null, 'High');
  assert.equal(none.exposedPopulation, 0);
  assert.equal(none.confidence, 'Very low');
  assert.equal(exposureFractionForScore(60), 0.35);
  assert.equal(exposureFractionForScore(100), 0.85);
});

test('historical comparison computes heuristic indices, closest analog and handles missing figures', () => {
  const station = {
    historicalEvents: [
      { year: 2020, label: 'Major flood', rainfall24hMm: 200, affected: 500000, source: 'test' },
      { year: 2010, label: 'Qualitative event', source: 'test' },
    ],
  };
  const comparison = compareHistoricalEvents(station, 50);
  assert.equal(comparison.events.length, 2);
  assert.equal(comparison.events[0].year, 2020);
  assert.equal(comparison.events[0].comparable, true);
  assert.ok((comparison.events[0].severityIndex ?? 0) > 50);
  assert.match(comparison.events[0].comparison, /below this event/);
  assert.equal(comparison.events[1].comparable, false);
  assert.equal(comparison.events[1].severityIndex, null);
  assert.equal(comparison.closestAnalog?.year, 2020);
  assert.equal(comparison.closestAnalog?.difference, Math.round(Math.abs((comparison.events[0].severityIndex ?? 0) - 50) * 10) / 10);
  const unavailable = compareHistoricalEvents(station, null);
  assert.equal(unavailable.closestAnalog, null);
});

test('data confidence falls when feeds are offline and uses reference elevation', () => {
  const live = computeDataConfidence({
    rainfallStatus: 'LIVE',
    dischargeStatus: 'LIVE',
    elevationSource: 'open-meteo',
    hasRainfall: true,
    hasDischarge: true,
    hasElevation: true,
    hasPopulation: true,
    hasDrainage: true,
    cwcConfigured: true,
    imdConfigured: true,
  });
  assert.equal(live.score, 97.6);
  assert.equal(live.label, 'High');
  const offline = computeDataConfidence({
    rainfallStatus: 'OFFLINE',
    dischargeStatus: 'OFFLINE',
    elevationSource: 'reference',
    hasRainfall: false,
    hasDischarge: false,
    hasElevation: true,
    hasPopulation: true,
    hasDrainage: true,
    cwcConfigured: false,
    imdConfigured: false,
  });
  assert.ok(offline.score < live.score);
  assert.equal(offline.label, 'Very low');
  assert.ok(offline.components.some((component) => component.detail.includes('missing: rainfall, river discharge')));
});

test('scenario scorer returns a simulated assessment bound to the baseline station', () => {
  const station = FLOOD_STATIONS[0];
  const severe = scoreFloodScenario({
    station,
    rainfall24hMm: 250,
    rainfall72hMm: 450,
    forecast24hMm: 150,
    dischargeAnomalyRatio: 2.2,
    elevationM: null,
    populationDensityPerSqKm: null,
    drainageCapacity: null,
  });
  const calm = scoreFloodScenario({
    station,
    rainfall24hMm: 0,
    rainfall72hMm: 0,
    forecast24hMm: 0,
    dischargeAnomalyRatio: 0.6,
    elevationM: null,
    populationDensityPerSqKm: null,
    drainageCapacity: null,
  });
  assert.ok(typeof severe.risk.score === 'number');
  assert.ok((severe.risk.score ?? 0) > (calm.risk.score ?? 100));
  assert.ok(severe.exposure && severe.exposure.exposedPopulation > 0);
  const empty = scoreFloodScenario({
    station: null,
    rainfall24hMm: null,
    rainfall72hMm: null,
    forecast24hMm: null,
    dischargeAnomalyRatio: null,
    elevationM: null,
    populationDensityPerSqKm: null,
    drainageCapacity: null,
  });
  assert.equal(empty.risk.score, null);
  assert.equal(empty.exposure, null);
});

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://test:test@127.0.0.1:1/test';
process.env.BETTER_AUTH_SECRET = process.env.BETTER_AUTH_SECRET || 'test-only-secret-not-for-real-resources';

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
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  const { pool } = await import('../src/server/database/postgres');
  await pool.end();
});

test('flood station list and unknown station lookups respond correctly', async () => {
  const listResponse = await fetch(`${baseUrl}/api/flood/stations`);
  assert.equal(listResponse.status, 200);
  const listBody = (await listResponse.json()) as { total: number; data: { id: string }[] };
  assert.equal(listBody.total, FLOOD_STATIONS.length);
  assert.ok(listBody.data.some((station) => station.id === 'brahmaputra-dibrugarh'));

  const missingResponse = await fetch(`${baseUrl}/api/flood/station/does-not-exist`);
  assert.equal(missingResponse.status, 404);
});

test('flood scenario endpoint validates inputs and scores valid what-if requests', async () => {
  const invalid = await fetch(`${baseUrl}/api/flood/assess`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rainfall24hMm: -20 }),
  });
  assert.equal(invalid.status, 400);

  const unknownStation = await fetch(`${baseUrl}/api/flood/assess`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ stationId: 'nope', rainfall24hMm: 100 }),
  });
  assert.equal(unknownStation.status, 404);

  const valid = await fetch(`${baseUrl}/api/flood/assess`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      stationId: 'brahmaputra-dibrugarh',
      rainfall24hMm: 250,
      rainfall72hMm: 450,
      forecast24hMm: 150,
      dischargeAnomalyRatio: 2.2,
    }),
  });
  assert.equal(valid.status, 200);
  const body = (await valid.json()) as { status: string; data: { simulated: boolean; baselineStationId: string; risk: { score: number; factors: unknown[] }; exposure: { exposedPopulation: number } } };
  assert.equal(body.status, 'success');
  assert.equal(body.data.simulated, true);
  assert.equal(body.data.baselineStationId, 'brahmaputra-dibrugarh');
  assert.equal(body.data.risk.factors.length, 5);
  assert.ok(typeof body.data.risk.score === 'number' && body.data.risk.score > 0);
  assert.ok(body.data.exposure.exposedPopulation > 0);
});
