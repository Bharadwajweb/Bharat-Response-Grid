import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CYCLONE_RISK_THRESHOLDS,
  CYCLONE_RISK_WEIGHTS,
  basinOf,
  computeCycloneConfidence,
  distanceToRingKm,
  estimateHubExposedPopulation,
  exposureFractionForHub,
  haversineKm,
  isHubInScope,
  parseGdacsGeometry,
  pointInRing,
  scoreCycloneRisk,
  strongestSwathAt,
} from '../src/server/services/cycloneEngine';
import { CYCLONE_COAST_HUBS, coastalVulnerability } from '../src/data/cycloneCoast';

function ringAround(lat: number, lng: number, delta: number): [number, number][] {
  return [
    [lat - delta, lng - delta],
    [lat - delta, lng + delta],
    [lat + delta, lng + delta],
    [lat + delta, lng - delta],
    [lat - delta, lng - delta],
  ];
}

function geoJsonRing(lat: number, lng: number, delta: number): number[][] {
  return ringAround(lat, lng, delta).map(([la, ln]) => [ln, la]);
}

const SAMPLE_GEOMETRY = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { Class: 'Point_Polygon_Point_0', polygonlabel: '01/11 00:00 UTC', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Point', coordinates: [78.4, 5.6] },
    },
    {
      type: 'Feature',
      properties: { Class: 'Point_Polygon_Point_1', polygonlabel: '02/11 12:00 UTC', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Point', coordinates: [79.8, 10.2] },
    },
    {
      type: 'Feature',
      properties: { Class: 'Point_Polygon_Point_2', polygonlabel: '03/11 06:00 UTC', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Point', coordinates: [80.2, 15.8] },
    },
    {
      // GDACS buffers observed track positions as small polygons — the parser must use the ring centroid.
      type: 'Feature',
      properties: { Class: 'Point_Polygon_Point_3', polygonlabel: '03/11 18:00 UTC', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Polygon', coordinates: [geoJsonRing(14.0, 84.0, 0.02)] },
    },
    {
      type: 'Feature',
      properties: { Class: 'Poly_Green', polygonlabel: '60 km/h', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Polygon', coordinates: [geoJsonRing(15.8, 80.2, 1.5)] },
    },
    {
      type: 'Feature',
      properties: { Class: 'Poly_Orange', polygonlabel: '90 km/h', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Polygon', coordinates: [geoJsonRing(15.8, 80.2, 1.0)] },
    },
    {
      type: 'Feature',
      properties: { Class: 'Poly_Red', polygonlabel: '120 km/h', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Polygon', coordinates: [geoJsonRing(15.8, 80.2, 0.5)] },
    },
    {
      type: 'Feature',
      properties: { Class: 'Poly_Red', polygonlabel: '04/11 06:00', polygondate: '2026-11-04T06:00:00' },
      geometry: { type: 'Polygon', coordinates: [geoJsonRing(17.5, 81.0, 0.8)] },
    },
    {
      type: 'Feature',
      properties: { Class: 'Poly_Cones', polygonlabel: 'Uncertainty Cones', polygondate: '2026-11-03T06:00:00' },
      geometry: { type: 'Polygon', coordinates: [geoJsonRing(17.0, 81.0, 1.0)] },
    },
  ],
};

test('haversineKm returns plausible great-circle distances', () => {
  const chennaiToVizag = haversineKm(13.0827, 80.2707, 17.6868, 83.2185);
  assert.ok(chennaiToVizag > 580 && chennaiToVizag < 630, `expected ~600 km, got ${chennaiToVizag}`);
  assert.equal(haversineKm(20, 80, 20, 80), 0);
});

test('pointInRing and distanceToRingKm work on [lat, lng] rings', () => {
  const ring = ringAround(15, 80, 1);
  assert.equal(pointInRing(15, 80, ring), true);
  assert.equal(pointInRing(25, 80, ring), false);
  assert.equal(distanceToRingKm(15, 80, ring), 0);
  const outside = distanceToRingKm(17, 80, ring);
  assert.ok(outside !== null && outside > 100 && outside < 120, `expected ~111 km, got ${outside}`);
});

test('parseGdacsGeometry extracts sorted observed track, wind swaths and forecast cone', () => {
  const geometry = parseGdacsGeometry(SAMPLE_GEOMETRY);
  assert.equal(geometry.track.length, 4);
  assert.equal(geometry.track[0].time, '2026-11-01T00:00:00.000Z');
  assert.equal(geometry.track[2].time, '2026-11-03T06:00:00.000Z');
  assert.equal(geometry.track[3].time, '2026-11-03T18:00:00.000Z');
  assert.ok(Math.abs(geometry.track[3].lat - 14.0) < 0.01, `centroid lat ${geometry.track[3].lat}`);
  assert.ok(Math.abs(geometry.track[3].lng - 84.0) < 0.01, `centroid lng ${geometry.track[3].lng}`);
  assert.equal(geometry.latestObservedAt, '2026-11-03T18:00:00.000Z');
  assert.equal(geometry.swaths.length, 4);
  assert.equal(geometry.swaths.filter((swath) => swath.forecast).length, 1);
  assert.equal(geometry.swaths.find((swath) => swath.forecast)?.thresholdKmh, 120);
  assert.ok(geometry.cone && geometry.cone.length === 5);
});

test('parseGdacsGeometry ignores malformed payloads', () => {
  const geometry = parseGdacsGeometry({ type: 'Nope' });
  assert.deepEqual(geometry, { track: [], swaths: [], cone: null, latestObservedAt: null });
});

test('strongestSwathAt picks the highest wind threshold containing the point', () => {
  const { swaths } = parseGdacsGeometry(SAMPLE_GEOMETRY);
  const strongest = strongestSwathAt(15.8, 80.2, swaths);
  assert.equal(strongest?.thresholdKmh, 120);
  assert.equal(strongest?.forecast, false);
  const forecastOnly = strongestSwathAt(17.5, 81.0, swaths);
  assert.equal(forecastOnly?.thresholdKmh, 120);
  assert.equal(forecastOnly?.forecast, true);
  assert.equal(strongestSwathAt(28.6, 77.2, swaths), null);
});

test('scoreCycloneRisk combines all five weighted factors transparently', () => {
  const risk = scoreCycloneRisk({
    windExposureKmh: 120,
    distanceToInfluenceKm: 100,
    coastalVulnerability: 0.8,
    districtPopulation: 5_000_000,
    eventMaxWindKmh: 200,
    alertScore: 3,
  });
  assert.equal(risk.factors.length, 5);
  assert.equal(risk.weightsNormalised, false);
  assert.equal(risk.score, 69);
  assert.equal(risk.level, 'high');
  assert.ok(Math.abs(Object.values(CYCLONE_RISK_WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(risk.factors.find((factor) => factor.key === 'windExposure')?.rawScore, 50);
  assert.equal(risk.factors.find((factor) => factor.key === 'trackProximity')?.rawScore, 75);
  assert.ok(risk.summary.includes('69/100'));
});

test('scoreCycloneRisk re-normalises weights when inputs are missing and never invents zero risk', () => {
  const partial = scoreCycloneRisk({
    windExposureKmh: null,
    distanceToInfluenceKm: 0,
    coastalVulnerability: 0.5,
    districtPopulation: null,
    eventMaxWindKmh: null,
    alertScore: null,
  });
  assert.equal(partial.weightsNormalised, true);
  assert.deepEqual(partial.missingInputs.sort(), ['Population exposure', 'System severity', 'Wind swath exposure'].sort());
  // Track proximity 100 with weight 0.2, vulnerability 50 with weight 0.2 -> (20 + 10) / 0.4 = 75
  assert.equal(partial.score, 75);
  assert.equal(partial.level, 'critical');
  const windFactor = partial.factors.find((factor) => factor.key === 'windExposure');
  assert.equal(windFactor?.missing, true);
  assert.equal(windFactor?.effectiveWeight, null);
  assert.equal(windFactor?.weightedScore, null);
  const trackFactor = partial.factors.find((factor) => factor.key === 'trackProximity');
  assert.equal(trackFactor?.effectiveWeight, 0.5);

  const empty = scoreCycloneRisk({
    windExposureKmh: null,
    distanceToInfluenceKm: null,
    coastalVulnerability: null,
    districtPopulation: null,
    eventMaxWindKmh: null,
    alertScore: null,
  });
  assert.equal(empty.score, null);
  assert.equal(empty.level, 'unknown');
});

test('risk thresholds classify scores consistently', () => {
  const low = scoreCycloneRisk({
    windExposureKmh: 60,
    distanceToInfluenceKm: 350,
    coastalVulnerability: 0.35,
    districtPopulation: 200_000,
    eventMaxWindKmh: 65,
    alertScore: null,
  });
  assert.ok(low.score !== null && low.score < CYCLONE_RISK_THRESHOLDS.moderate);
  assert.equal(low.level, 'low');
});

test('hub exposure and population estimates follow the documented planning fractions', () => {
  assert.equal(exposureFractionForHub(120, 10, true), 0.5);
  assert.equal(exposureFractionForHub(90, 10, true), 0.35);
  assert.equal(exposureFractionForHub(60, 10, true), 0.2);
  assert.equal(exposureFractionForHub(null, 300, true), 0.05);
  assert.equal(exposureFractionForHub(120, 10, false), 0);
  assert.equal(estimateHubExposedPopulation(1_000_000, 120, 5, true), 500_000);
  assert.equal(estimateHubExposedPopulation(1_000_000, 120, 5, false), 0);
  assert.equal(isHubInScope(599, false), true);
  assert.equal(isHubInScope(601, false), false);
  assert.equal(isHubInScope(null, true), true);
});

test('computeCycloneConfidence reflects feed, geometry and official-feed availability', () => {
  const high = computeCycloneConfidence({
    listStatus: 'LIVE',
    geometryAvailable: true,
    trackPoints: 10,
    hasWindSwath: true,
    hasCone: true,
    hubMetadataComplete: true,
    imdConfigured: false,
    incoisConfigured: false,
  });
  assert.equal(high.score, 90);
  assert.equal(high.label, 'High');
  assert.ok(high.notes.some((note) => note.includes('IMD')));

  const offline = computeCycloneConfidence({
    listStatus: 'OFFLINE',
    geometryAvailable: false,
    trackPoints: 0,
    hasWindSwath: false,
    hasCone: false,
    hubMetadataComplete: true,
    imdConfigured: false,
    incoisConfigured: false,
  });
  assert.ok(offline.score < 35);
  assert.equal(offline.label, 'Very low');
});

test('basinOf distinguishes the Arabian Sea and Bay of Bengal', () => {
  assert.equal(basinOf(15, 70), 'Arabian Sea');
  assert.equal(basinOf(15, 85), 'Bay of Bengal');
  assert.equal(basinOf(45, 150), 'Other basin');
});

test('curated coastal hubs have complete planning metadata', () => {
  assert.equal(CYCLONE_COAST_HUBS.length, 60);
  for (const hub of CYCLONE_COAST_HUBS) {
    assert.ok(hub.districtPopulation > 0, `${hub.id} missing population`);
    assert.ok(hub.coastalVulnerability > 0 && hub.coastalVulnerability <= 1, `${hub.id} vulnerability out of range`);
    assert.equal(hub.vulnerabilityNote.length > 10, true);
  }
  const island = coastalVulnerability({ kind: 'Island hub', stateOrUT: 'Lakshadweep', lowLying: true });
  const city = coastalVulnerability({ kind: 'Coastal city', stateOrUT: 'Goa', lowLying: false });
  assert.ok(island.value > city.value);
});
