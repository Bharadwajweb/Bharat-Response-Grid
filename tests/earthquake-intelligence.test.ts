import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { EarthquakeEvent } from '../src/types';
import type { EarthquakeImpactAssessment, EarthquakeImpactInput, EarthquakeSettlement } from '../src/types/earthquake';
import {
  assessEarthquakeEvent,
  assessEarthquakeImpact,
  classifyDepth,
  computeEarthquakeConfidence,
  dailyActivity,
  depthCounts,
  energyAnalysis,
  estimateIntensity,
  evaluateExposure,
  inIndiaEarthquakeBbox,
  magnitudeBins,
  regionActivity,
  shakingRadiusKm,
  summarizeDepths,
} from '../src/server/services/earthquakeEngine';
import { getEarthquakeOverview } from '../src/server/services/earthquakeService';

function assertClose(actual: number, expected: number, tolerance: number) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be within ${tolerance} of ${expected}`);
}

function scoreImpact(input: EarthquakeImpactInput): EarthquakeImpactAssessment {
  return assessEarthquakeImpact(input);
}

function assessDaily(event: EarthquakeEvent, settlements: EarthquakeSettlement[]) {
  return assessEarthquakeEvent(event, settlements, 'daily');
}

const SETTLEMENTS: EarthquakeSettlement[] = [
  { id: 'alpha', name: 'Alpha City', state: 'Test State', lat: 28.6139, lng: 77.209, population: 1_000_000, seismicZone: 4 },
  { id: 'beta', name: 'Beta Port', state: 'Coast State', lat: 19.076, lng: 72.8777, population: 4_000_000, seismicZone: 3 },
];

const EVENT = (overrides: Partial<EarthquakeEvent> = {}): EarthquakeEvent => ({
  id: 'eq-test-1',
  place: '10 km W of Alpha City',
  magnitude: 5.0,
  depthKm: 10,
  time: Date.UTC(2026, 11, 22, 4, 30),
  latitude: 28.6139,
  longitude: 77.209,
  tsunami: 0,
  url: 'https://earthquake.usgs.gov/earthquakes/eventpage/test',
  source: 'USGS Earthquake Hazards Program',
  ...overrides,
});

test('inIndiaEarthquakeBbox accepts the India region and rejects events outside it', () => {
  assert.equal(inIndiaEarthquakeBbox(28.6, 77.2), true);
  assert.equal(inIndiaEarthquakeBbox(17.7, 83.2), true);
  assert.equal(inIndiaEarthquakeBbox(6, 68), true);
  assert.equal(inIndiaEarthquakeBbox(38, 98), true);
  assert.equal(inIndiaEarthquakeBbox(5.9, 77), false);
  assert.equal(inIndiaEarthquakeBbox(28.6, 98.1), false);
  assert.equal(inIndiaEarthquakeBbox(37.77, -122.4), false);
});

test('classifyDepth splits events into shallow, intermediate and deep screening bands', () => {
  assert.equal(classifyDepth(10).depthClass, 'shallow');
  assert.equal(classifyDepth(35).depthClass, 'shallow');
  assert.equal(classifyDepth(35.1).depthClass, 'intermediate');
  assert.equal(classifyDepth(70).depthClass, 'intermediate');
  assert.equal(classifyDepth(70.1).depthClass, 'deep');
  assert.equal(classifyDepth(400).depthClass, 'deep');
  assert.match(classifyDepth(10).note, /shallow events produce stronger surface shaking/i);
  assert.equal(classifyDepth(-5).depthKm, 0);
});

test('energyAnalysis follows the Gutenberg–Richter energy–magnitude relation', () => {
  const five = energyAnalysis(5);
  assert.equal(five.joulesLog10, 12.3);
  assertClose(five.tntTons, 477, 1);
  const six = energyAnalysis(6);
  assert.equal(six.joulesLog10, 13.8);
  assertClose(six.tntTons, 15080, 30);
  assert.ok(six.tntTons > five.tntTons * 30);
});

test('estimateIntensity decreases with distance and depth and stays within MMI 1–12', () => {
  const near = estimateIntensity(5, 10, 10);
  assert.equal(near, 5.8);
  assert.ok(estimateIntensity(5, 10, 50) < estimateIntensity(5, 10, 20));
  assert.ok(estimateIntensity(5, 100, 10) < estimateIntensity(5, 10, 10));
  assert.ok(estimateIntensity(6, 10, 10) > estimateIntensity(5, 10, 10));
  assert.equal(estimateIntensity(9, 5, 0), 12);
  assert.equal(estimateIntensity(2.5, 10, 600), 1);
});

test('shakingRadiusKm inverts the intensity model and returns zero when the footprint never reaches the surface', () => {
  assertClose(shakingRadiusKm(5, 10, 6), 5.4, 0.2);
  assertClose(shakingRadiusKm(5, 10, 5), 39.6, 0.5);
  assert.equal(shakingRadiusKm(5, 50, 6), 0);
  assert.ok(shakingRadiusKm(6.5, 10, 6) > shakingRadiusKm(5, 10, 6));
});

test('evaluateExposure screens reference cities by straight-line distance and modelled intensity', () => {
  const exposure = evaluateExposure(EVENT(), SETTLEMENTS);
  assert.equal(exposure.nearestSettlement?.id, 'alpha');
  assert.equal(exposure.nearestSettlement?.distanceKm, 0);
  assert.equal(exposure.settlementsInRange, 1);
  assert.equal(exposure.exposedPlaces.length, 1);
  assert.equal(exposure.exposedPlaces[0].id, 'alpha');
  assert.equal(exposure.exposedPlaces[0].intensity, 6.1);
  assert.equal(exposure.exposedPlaces[0].shakingBand, 'strong');
  assert.equal(exposure.exposedPlaces[0].intensityLabel, 'VI – Strong');
  assert.equal(exposure.exposedPopulation, 1_000_000);
  assert.equal(exposure.strongShakingPopulation, 1_000_000);
  assert.equal(exposure.maxIntensity, 6.1);
  assert.equal(exposure.affectedZoneScore, 75);
});

test('evaluateExposure reports missing exposure when no reference city is in the screening radius', () => {
  const exposure = evaluateExposure(EVENT({ latitude: 5, longitude: 95 }), SETTLEMENTS);
  assert.equal(exposure.settlementsInRange, 0);
  assert.equal(exposure.exposedPlaces.length, 0);
  assert.equal(exposure.exposedPopulation, 0);
  assert.equal(exposure.maxIntensity, null);
  assert.equal(exposure.affectedZoneScore, null);
  assert.ok(exposure.nearestSettlement, 'nearest settlement is still reported for context');
});

test('evaluateExposure keeps zero exposure separate from missing exposure for a weak event', () => {
  const exposure = evaluateExposure(EVENT({ magnitude: 2.6, depthKm: 30 }), SETTLEMENTS);
  assert.equal(exposure.settlementsInRange, 1);
  assert.equal(exposure.exposedPlaces.length, 0);
  assert.equal(exposure.exposedPopulation, 0);
  assert.equal(exposure.strongShakingPopulation, 0);
  assert.equal(exposure.affectedZoneScore, null);
});

test('assessEarthquakeImpact scores explainable factors and re-normalises missing inputs', () => {
  const full = scoreImpact({
    magnitude: 5.0,
    depthKm: 10,
    exposedPopulation: 1_000_000,
    settlementsInRange: 1,
    zoneScore: 75,
  });
  assert.equal(full.score, 63);
  assert.equal(full.level, 'high');
  assert.equal(full.weightsNormalised, false);
  assert.equal(full.factors.length, 4);
  assert.equal(full.factors[0].rawScore, 50);
  assert.equal(full.factors[1].rawScore, 100);
  assert.match(full.summary, /Largest contribution: population exposure/);

  const partial = scoreImpact({
    magnitude: 5.0,
    depthKm: 10,
    exposedPopulation: null,
    settlementsInRange: 0,
    zoneScore: null,
  });
  assert.equal(partial.score, 67);
  assert.equal(partial.weightsNormalised, true);
  assert.deepEqual(partial.missingInputs, ['Population exposure', 'Seismic zone vulnerability']);
  assert.equal(partial.factors[0].effectiveWeight, 0.667);
  assert.equal(partial.factors[2].missing, true);

  const zeroExposure = scoreImpact({
    magnitude: 2.6,
    depthKm: 30,
    exposedPopulation: 0,
    settlementsInRange: 1,
    zoneScore: null,
  });
  assert.equal(zeroExposure.factors[2].missing, false);
  assert.equal(zeroExposure.factors[2].rawScore, 0);
  assert.deepEqual(zeroExposure.missingInputs, ['Seismic zone vulnerability']);

  const unavailable = scoreImpact({
    magnitude: null,
    depthKm: null,
    exposedPopulation: null,
    settlementsInRange: 0,
    zoneScore: null,
  });
  assert.equal(unavailable.score, null);
  assert.equal(unavailable.level, 'unknown');
  assert.equal(unavailable.label, 'Not assessed');
  assert.equal(unavailable.weightsNormalised, false);
});

test('assessEarthquakeEvent combines depth, energy, exposure and impact into one assessment', () => {
  const event = assessDaily(EVENT({ magnitude: 5.2, depthKm: 12 }), SETTLEMENTS);
  assert.equal(event.window, 'daily');
  assert.equal(event.inIndiaRegion, true);
  assert.equal(event.depth.depthClass, 'shallow');
  assert.equal(event.energy.joulesLog10, 12.6);
  assert.equal(event.nearestSettlement?.id, 'alpha');
  assert.equal(event.exposedPlaces.length, 1);
  assert.ok(event.strongShakingRadiusKm > 0);
  assert.ok(event.moderateShakingRadiusKm > event.strongShakingRadiusKm);
  assert.ok(event.impact.score !== null && event.impact.score >= 55);
  assert.equal(event.impact.factors.length, 4);
});

test('magnitudeBins uses half-open bins so boundary magnitudes count exactly once', () => {
  const bins = magnitudeBins([{ magnitude: 4.5 }, { magnitude: 4.99 }, { magnitude: 5.0 }, { magnitude: 5.9 }, { magnitude: 6.0 }, { magnitude: 6.99 }, { magnitude: 7.0 }, { magnitude: 8.2 }]);
  assert.deepEqual(bins.map((bin) => bin.count), [2, 2, 2, 2]);
  assert.equal(magnitudeBins([{ magnitude: 4.2 }]).reduce((sum, bin) => sum + bin.count, 0), 0);
});

test('depthCounts and summarizeDepths summarise the catalog', () => {
  const events = [{ depthKm: 10 }, { depthKm: 20 }, { depthKm: 40 }, { depthKm: 80 }, { depthKm: 100 }];
  assert.deepEqual(depthCounts(events), { shallow: 2, intermediate: 1, deep: 2 });
  const summary = summarizeDepths(events);
  assert.equal(summary.meanDepthKm, 50);
  assert.equal(summary.medianDepthKm, 40);
  assert.deepEqual(summarizeDepths([]), { meanDepthKm: null, medianDepthKm: null });
});

test('dailyActivity zero-fills the trailing window and ignores events outside it', () => {
  const now = Date.UTC(2026, 11, 22, 12);
  const points = dailyActivity(
    [
      { time: Date.UTC(2026, 11, 22, 1), magnitude: 4.8 },
      { time: Date.UTC(2026, 11, 22, 3), magnitude: 5.4 },
      { time: Date.UTC(2026, 11, 21, 20), magnitude: 5.2 },
      { time: Date.UTC(2026, 11, 10, 9), magnitude: 6.0 },
    ],
    5,
    now
  );
  assert.equal(points.length, 5);
  assert.equal(points[0].date, '2026-12-18');
  assert.equal(points[4].date, '2026-12-22');
  assert.deepEqual(points[4], { date: '2026-12-22', count: 2, maxMagnitude: 5.4 });
  assert.deepEqual(points[3], { date: '2026-12-21', count: 1, maxMagnitude: 5.2 });
  assert.deepEqual(points[0], { date: '2026-12-18', count: 0, maxMagnitude: null });
});

test('regionActivity attributes events to the nearest reference city within the distance cap', () => {
  const activity = regionActivity(
    [
      { latitude: 28.6, longitude: 77.2 },
      { latitude: 28.7, longitude: 77.3 },
      { latitude: 19.1, longitude: 72.9 },
      { latitude: 5, longitude: 95 },
    ],
    SETTLEMENTS,
    300
  );
  assert.deepEqual(activity, [
    { name: 'Alpha City', state: 'Test State', count: 2 },
    { name: 'Beta Port', state: 'Coast State', count: 1 },
  ]);
});

test('computeEarthquakeConfidence rewards live feeds and complete reference data', () => {
  const high = computeEarthquakeConfidence({ feedStatus: 'LIVE', historyStatus: 'LIVE', inRegionCount: 2, historyTotal: 30, settlementsComplete: true });
  assert.equal(high.score, 100);
  assert.equal(high.label, 'High');
  assert.ok(high.notes.some((note) => note.includes('Reference city table complete')));

  const low = computeEarthquakeConfidence({ feedStatus: 'OFFLINE', historyStatus: 'OFFLINE', inRegionCount: 0, historyTotal: 0, settlementsComplete: false });
  assert.equal(low.score, 15);
  assert.equal(low.label, 'Very low');
  assert.ok(low.notes.some((note) => note.includes('past-day feed is offline')));
});

test('USGS feeds and overview service stay truthful when mocked upstream data is served', async () => {
  const original = globalThis.fetch;
  const requestedUrls: string[] = [];
  const now = Date.now();
  const feature = (id: string, mag: number, lng: number, lat: number, depth: number, hoursAgo: number) => ({
    id,
    geometry: { coordinates: [lng, lat, depth] },
    properties: {
      mag,
      time: now - hoursAgo * 3_600_000,
      place: id,
      tsunami: 0,
      url: `https://earthquake.usgs.gov/earthquakes/eventpage/${id}`,
    },
  });
  globalThis.fetch = async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.includes('fdsnws/event/1/query')) {
      return new Response(
        JSON.stringify({
          type: 'FeatureCollection',
          metadata: { generated: now },
          features: [
            feature('hist-guwahati', 6.2, 91.7, 26.1, 20, 2),
            feature('hist-mumbai', 5.1, 72.9, 19.1, 12, 72),
            feature('hist-hindukush', 4.6, 70.0, 36.5, 90, 120),
          ],
        })
      );
    }
    return new Response(
      JSON.stringify({
        type: 'FeatureCollection',
        metadata: { generated: now },
        features: [
          feature('eq-delhi', 5.2, 77.209, 28.6139, 10, 1),
          feature('eq-kohima', 4.8, 94.1, 25.6, 95, 3),
          feature('eq-california', 6.4, -122.4, 37.77, 8, 2),
        ],
      })
    );
  };

  try {
    const overview = await getEarthquakeOverview();
    assert.equal(requestedUrls.length, 2);
    assert.ok(requestedUrls.some((url) => url.includes('2.5_day.geojson')));
    const historyUrl = requestedUrls.find((url) => url.includes('fdsnws/event/1/query'));
    assert.ok(historyUrl);
    assert.match(historyUrl, /minmagnitude=4\.5/);
    assert.match(historyUrl, /minlatitude=6&maxlatitude=38/);
    assert.match(historyUrl, /minlongitude=68&maxlongitude=98/);
    assert.match(historyUrl, /limit=300/);

    assert.equal(overview.feed.status, 'LIVE');
    assert.equal(overview.feed.totalGlobal, 3);
    assert.equal(overview.feed.inRegion, 2);
    assert.equal(overview.feed.maxMagnitude, 5.2);
    assert.deepEqual(overview.events.map((event) => event.id), ['eq-delhi', 'eq-kohima']);
    assert.equal(overview.events[0].impact.score !== null, true);
    assert.equal(overview.events[1].depth.depthClass, 'deep');

    assert.equal(overview.history.status, 'LIVE');
    assert.equal(overview.history.total, 3);
    assert.equal(overview.history.largest?.id, 'hist-guwahati');
    assert.equal(overview.history.topEvents[0].id, 'hist-guwahati');
    assert.equal(overview.history.daily.length, 30);
    assert.equal(overview.history.magnitudeBins.map((bin) => bin.count).join(','), '1,1,1,0');
    assert.deepEqual(overview.history.depthCounts, { shallow: 2, intermediate: 0, deep: 1 });
    assert.equal(overview.history.daily.reduce((sum, day) => sum + day.count, 0), 3);
    assert.equal(overview.history.todayCount, overview.history.daily[overview.history.daily.length - 1].count);
    assert.equal(overview.history.regionActivity.reduce((sum, region) => sum + region.count, 0), 2);

    assert.equal(overview.sources.length, 2);
    assert.ok(overview.sources.every((source) => source.status === 'LIVE'));
    assert.equal(overview.confidence.label, 'High');
    assert.match(overview.disclaimer, /cannot be predicted/i);
    assert.ok(overview.methodology.notes.some((note) => note.includes('does not predict earthquakes')));
  } finally {
    globalThis.fetch = original;
  }
});
