import assert from 'node:assert/strict';
import test from 'node:test';
import type { RouteOption } from '../src/server/services/routingEngine';
import type { Incident } from '../src/types';
import { isValidIndiaGeometry } from '../src/server/services/districtBoundaryService';
import { routeOptionsOnRoadNetwork } from '../src/server/services/roadNetworkService';
import { distanceToPolylineKm, haversineDistanceKm, isValidCoordinate, queryNearbyFeatures } from '../src/server/services/spatialService';

const route: RouteOption = {
  id: 'TEST-ROUTE',
  name: 'Test route',
  type: 'RECOMMENDED',
  distanceKm: 3,
  estimatedTravelTimeMin: 15,
  riskLevel: 'low',
  riskExposureIndex: 0.1,
  waypoints: [[13.0178, 80.2285], [13.0067, 80.211]],
  elevationGainMeters: 0,
  keyCheckpoints: [],
  shelterDestinationId: 'SHELTER-1',
  shelterDestinationName: 'Test shelter',
  reason: 'Test',
  warnings: [],
  mode: 'VEHICULAR',
};

test('spatial helpers validate coordinates and query nearby points and road segments', () => {
  assert.equal(isValidCoordinate([13, 80]), true);
  assert.equal(isValidCoordinate([91, 80]), false);
  assert.ok(haversineDistanceKm([13, 80], [13, 80.1]) > 10);
  assert.ok(distanceToPolylineKm([13, 80.05], [[12.99, 80.05], [13.01, 80.05]]) < 0.01);

  const incident: Incident = {
      id: 'INC-1',
      title: 'Nearby incident',
      type: 'flood',
      severity: 'high',
      status: 'verified',
      location: { coordinates: { lat: 13.005, lng: 80 }, state: 'Tamil Nadu', district: 'Chennai', area: 'Test' },
      description: 'Test incident',
      reportedAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      assignedTeams: [],
      notes: [],
      timeline: [],
  };
  const results = queryNearbyFeatures([13, 80], 2, {
    incidents: [incident],
    shelters: [],
    roads: [{
      id: 'ROAD-1',
      roadName: 'Nearby road',
      roadNumber: '1',
      state: 'Tamil Nadu',
      district: 'Chennai',
      status: 'clear',
      affectedLengthKm: 0,
      elevationMeters: 0,
      path: [[12.99, 80], [13.01, 80]],
    }],
    hazards: [{ id: 'HAZ-1', latitude: 13.01, longitude: 80, impactRadiusKm: 2 }],
  });
  assert.equal(results.incidents.length, 1);
  assert.equal(results.roads.length, 1);
  assert.equal(results.hazards.length, 1);
});

test('district boundary validation only accepts bounded polygon geometry', () => {
  assert.equal(isValidIndiaGeometry({
    type: 'Polygon',
    coordinates: [[[80, 13], [80.1, 13], [80.1, 13.1], [80, 13]]],
  }), true);
  assert.equal(isValidIndiaGeometry({
    type: 'Polygon',
    coordinates: [[[10, 10], [10.1, 10], [10.1, 10.1], [10, 10]]],
  }), false);
});

test('road-network routes are accepted only with valid geometry and matching endpoints', async () => {
  const validFetcher: typeof fetch = async () => new Response(JSON.stringify({
    code: 'Ok',
    routes: [{
      distance: 3400,
      duration: 900,
      geometry: {
        type: 'LineString',
        coordinates: [[80.2285, 13.0178], [80.22, 13.012], [80.211, 13.0067]],
      },
    }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const valid = await routeOptionsOnRoadNetwork([route], [], [], validFetcher, 'https://router.example.test');
  assert.equal(valid.status, 'validated');
  assert.equal(valid.routes[0].networkValidated, true);
  assert.equal(valid.routes[0].distanceKm, 3.4);
  assert.equal(valid.routes[0].waypoints.length, 3);

  const invalidFetcher: typeof fetch = async () => new Response(JSON.stringify({
    code: 'Ok',
    routes: [{
      distance: 3400,
      duration: 900,
      geometry: { type: 'LineString', coordinates: [[80.2285, 13.0178], [80.3, 13.2]] },
    }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const invalid = await routeOptionsOnRoadNetwork([route], [], [], invalidFetcher, 'https://router.example.test');
  assert.equal(invalid.status, 'unavailable');
  assert.equal(invalid.routes[0].networkValidated, false);
  assert.match(invalid.routes[0].networkWarning || '', /invalid geometry/);
});

test('road-network validation flags routes crossing reported closures and hazard buffers', async () => {
  const fetcher: typeof fetch = async () => new Response(JSON.stringify({
    code: 'Ok',
    routes: [{
      distance: 3400,
      duration: 900,
      geometry: {
        type: 'LineString',
        coordinates: [[80.2285, 13.0178], [80.22, 13.012], [80.211, 13.0067]],
      },
    }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const result = await routeOptionsOnRoadNetwork([route], [{
    id: 'HAZ-1',
    title: 'Flood buffer',
    category: 'flood',
    severity: 'high',
    latitude: 13.012,
    longitude: 80.22,
    impactRadiusKm: 0.2,
    description: 'test',
  }], [{
    id: 'ROAD-1',
    roadName: 'Closed road',
    roadNumber: '1',
    state: 'Tamil Nadu',
    district: 'Chennai',
    status: 'blocked',
    affectedLengthKm: 1,
    elevationMeters: 0,
    path: [[13.0119, 80.2199], [13.0121, 80.2201]],
  }], fetcher, 'https://router.example.test');
  assert.equal(result.routes[0].networkValidated, true);
  assert.match(result.routes[0].networkWarning || '', /blocked road/);
  assert.match(result.routes[0].networkWarning || '', /impact buffer/);
});

test('driving-only provider does not validate pedestrian routes', async () => {
  const pedestrianRoute = { ...route, mode: 'PEDESTRIAN' as const };
  const result = await routeOptionsOnRoadNetwork([pedestrianRoute], [], [], async () => {
    throw new Error('fetch should not be called for a non-driving route');
  }, 'https://router.example.test');
  assert.equal(result.status, 'unavailable');
  assert.equal(result.routes[0].networkValidated, false);
  assert.match(result.routes[0].networkWarning || '', /validates driving routes only/);
});
