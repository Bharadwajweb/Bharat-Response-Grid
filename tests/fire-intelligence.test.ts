import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FIRE_CLUSTER_CELL_DEG,
  FIRE_RISK_WEIGHTS,
  clusterHotspots,
  computeFireConfidence,
  inIndiaFireBbox,
  nearestSettlement,
  parseFirmsDetections,
  scoreFireRisk,
  temporalAnalysis,
} from '../src/server/services/fireEngine';
import { FIRE_SETTLEMENTS } from '../src/data/fireSettlements';

const ROW = (overrides: Record<string, string>) => ({
  latitude: '28.6139',
  longitude: '77.209',
  bright_ti4: '325',
  scan: '0.4',
  track: '0.4',
  acq_date: '2026-12-21',
  acq_time: '0834',
  satellite: 'N20',
  confidence: 'nominal',
  version: '2.0NRT',
  bright_ti5: '290',
  frp: '12.5',
  daynight: 'D',
  ...overrides,
});

test('parseFirmsDetections validates and normalises FIRMS CSV rows', () => {
  const rows = [
    ROW({}),
    ROW({ confidence: 'high', frp: '35.2', daynight: 'N', acq_time: '45' }),
    ROW({ latitude: '120', longitude: '77' }),
    ROW({ acq_date: '21-12-2026' }),
    ROW({ acq_time: 'xx' }),
    ROW({ confidence: 'weird', frp: 'n/a' }),
  ];
  const hotspots = parseFirmsDetections(rows);
  assert.equal(hotspots.length, 3);
  const first = hotspots[0];
  assert.equal(first.lat, 28.614);
  assert.equal(first.lng, 77.209);
  assert.equal(first.acquiredAt, '2026-12-21T08:34:00.000Z');
  assert.equal(first.confidence, 'nominal');
  assert.equal(first.frp, 12.5);
  assert.equal(first.daynight, 'D');
  assert.equal(hotspots[1].confidence, 'high');
  assert.equal(hotspots[1].daynight, 'N');
  assert.equal(hotspots[1].acquiredAt, '2026-12-21T00:45:00.000Z');
  assert.equal(hotspots[2].confidence, 'unknown');
  assert.equal(hotspots[2].frp, null);
});

test('inIndiaFireBbox accepts Indian coordinates and rejects neighbours outside the box', () => {
  assert.equal(inIndiaFireBbox(28.6, 77.2), true);
  assert.equal(inIndiaFireBbox(8.1, 77.5), true);
  assert.equal(inIndiaFireBbox(0, 77), false);
  assert.equal(inIndiaFireBbox(40, 77), false);
  assert.equal(inIndiaFireBbox(28.6, 100), false);
});

test('clusterHotspots groups detections by 0.25 degree grid cell with FRP-weighted centroid and stats', () => {
  const hotspots = parseFirmsDetections([
    ROW({ latitude: '28.61', longitude: '77.21', frp: '10', confidence: 'high', daynight: 'N', acq_date: '2026-12-21', acq_time: '0100' }),
    ROW({ latitude: '28.70', longitude: '77.20', frp: '30', confidence: 'nominal', daynight: 'D', acq_date: '2026-12-22', acq_time: '0200' }),
    ROW({ latitude: '28.66', longitude: '77.23', frp: '20', confidence: 'low', daynight: 'D', acq_date: '2026-12-21', acq_time: '0300' }),
    ROW({ latitude: '29.10', longitude: '77.90', frp: '5', confidence: 'nominal' }),
  ]);
  const clusters = clusterHotspots(hotspots, FIRE_CLUSTER_CELL_DEG);
  assert.equal(clusters.length, 2);
  const main = clusters.find((cluster) => cluster.hotspotCount === 3);
  assert.ok(main, 'expected a 3-detection cluster');
  assert.equal(main.highConfidenceCount, 1);
  assert.equal(main.nominalConfidenceCount, 1);
  assert.equal(main.lowConfidenceCount, 1);
  assert.equal(main.totalFrp, 60);
  assert.equal(main.maxFrp, 30);
  assert.equal(main.nightCount, 1);
  assert.equal(main.earliestAt, '2026-12-21T01:00:00.000Z');
  assert.equal(main.latestAt, '2026-12-22T02:00:00.000Z');
  // FRP weighting pulls the centroid towards the 30 MW detection at 28.70, 77.20.
  assert.ok(main.centroid[0] > 28.65 && main.centroid[0] < 28.70, `centroid lat ${main.centroid[0]}`);
  assert.equal(clusters[0].id, 'fire-cluster-1');
  assert.equal(clusters[0].hotspotCount >= clusters[1].hotspotCount, true);
});

test('clusterHotspots returns nothing for no detections', () => {
  assert.deepEqual(clusterHotspots([]), []);
});

test('nearestSettlement measures straight-line distance to the closest reference city', () => {
  const nearDelhi = nearestSettlement(28.62, 77.21, FIRE_SETTLEMENTS);
  assert.equal(nearDelhi?.id, 'delhi');
  assert.ok(nearDelhi !== null && nearDelhi.distanceKm < 25);
  const nearKohima = nearestSettlement(25.67, 94.11, FIRE_SETTLEMENTS);
  assert.equal(nearKohima?.id, 'kohima');
  assert.equal(nearestSettlement(20, 80, []), null);
});

test('scoreFireRisk combines all five weighted factors transparently', () => {
  const risk = scoreFireRisk({
    maxFrp: 20,
    totalFrp: 40,
    hotspotCount: 10,
    confidenceCounts: { high: 2, nominal: 3, low: 0 },
    nearestSettlementKm: 50,
    settlementPopulation: 1_000_000,
  });
  assert.equal(risk.factors.length, 5);
  assert.equal(risk.weightsNormalised, false);
  assert.equal(risk.score, 56);
  assert.equal(risk.level, 'high');
  assert.ok(Math.abs(Object.values(FIRE_RISK_WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(risk.factors.find((factor) => factor.key === 'fireIntensity')?.rawScore, 50);
  assert.equal(risk.factors.find((factor) => factor.key === 'detectionConfidence')?.rawScore, 76);
  assert.ok(risk.summary.includes('56/100'));
});

test('scoreFireRisk re-normalises weights for missing inputs and never invents a score without data', () => {
  const partial = scoreFireRisk({
    maxFrp: null,
    totalFrp: null,
    hotspotCount: 10,
    confidenceCounts: null,
    nearestSettlementKm: 0,
    settlementPopulation: null,
  });
  assert.equal(partial.weightsNormalised, true);
  assert.deepEqual(
    partial.missingInputs.sort(),
    ['Detection confidence', 'Fire radiative power', 'Settlement population exposure'].sort()
  );
  // clusterSize 40 (weight 0.15) and settlementProximity 100 (weight 0.25) -> (6 + 25) / 0.4 = 77.5 -> 78
  assert.equal(partial.score, 78);
  assert.equal(partial.level, 'critical');
  const intensity = partial.factors.find((factor) => factor.key === 'fireIntensity');
  assert.equal(intensity?.missing, true);
  assert.equal(intensity?.effectiveWeight, null);

  const empty = scoreFireRisk({
    maxFrp: null,
    totalFrp: null,
    hotspotCount: null,
    confidenceCounts: null,
    nearestSettlementKm: null,
    settlementPopulation: null,
  });
  assert.equal(empty.score, null);
  assert.equal(empty.level, 'unknown');
});

test('temporalAnalysis aggregates detections by UTC day and keeps the latest days', () => {
  const hotspots = parseFirmsDetections([
    ROW({ acq_date: '2026-12-20', acq_time: '0100', frp: '10', confidence: 'high', daynight: 'N' }),
    ROW({ acq_date: '2026-12-21', acq_time: '0200', frp: '5', confidence: 'nominal', daynight: 'D' }),
    ROW({ acq_date: '2026-12-21', acq_time: '0300', frp: '7.5', confidence: 'low', daynight: 'N' }),
    ROW({ acq_date: '2026-12-22', acq_time: '0400', frp: '1.25', confidence: 'high', daynight: 'D' }),
  ]);
  const days = temporalAnalysis(hotspots);
  assert.deepEqual(days.map((day) => day.date), ['2026-12-20', '2026-12-21', '2026-12-22']);
  const middle = days[1];
  assert.equal(middle.detections, 2);
  assert.equal(middle.highConfidence, 0);
  assert.equal(middle.night, 1);
  assert.equal(middle.totalFrp, 12.5);
  assert.equal(temporalAnalysis(hotspots, 2).length, 2);
});

test('computeFireConfidence reflects FIRMS, GDACS and reference-data availability', () => {
  const live = computeFireConfidence({
    firmsStatus: 'LIVE',
    hotspotCount: 200,
    clusterCount: 30,
    settlementsComplete: true,
    gdacsStatus: 'LIVE',
  });
  assert.equal(live.score, 90);
  assert.equal(live.label, 'High');
  const offline = computeFireConfidence({
    firmsStatus: 'OFFLINE',
    hotspotCount: 0,
    clusterCount: 0,
    settlementsComplete: false,
    gdacsStatus: 'OFFLINE',
  });
  assert.ok(offline.score < 35);
  assert.equal(offline.label, 'Very low');
  assert.ok(offline.notes.some((note) => note.includes('offline')));
});
