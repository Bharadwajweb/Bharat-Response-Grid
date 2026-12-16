import assert from 'node:assert/strict';
import test from 'node:test';
import { clusterIncidents, haversineKm, rankSheltersLocally } from '../src/utils/gisMath.ts';
import { MOCK_INCIDENTS } from '../src/data/incidents.ts';
import { MOCK_SHELTERS } from '../src/data/mockData.ts';

test('haversineKm calculates approximate Chennai to Visakhapatnam distance', () => {
  const dist = haversineKm(13.0827, 80.2707, 17.6868, 83.2185);
  assert.ok(dist > 550 && dist < 660, `Expected ~600 km, got ${dist}`);
});

test('clusterIncidents groups spatially proximate incidents and preserves total count', () => {
  const clusters = clusterIncidents(MOCK_INCIDENTS, 60);
  assert.ok(clusters.length > 0 && clusters.length <= MOCK_INCIDENTS.length);
  const memberTotal = clusters.reduce((s, c) => s + c.incidents.length, 0);
  assert.equal(memberTotal, MOCK_INCIDENTS.length);
});

test('rankSheltersLocally filters full/closed shelters and ranks active shelters by MCDA score', () => {
  const ranked = rankSheltersLocally(13.0067, 80.2206, 500, MOCK_SHELTERS);
  assert.ok(ranked.length > 0);
  assert.ok(ranked.every((r) => r.shelter.status === 'active' && r.remainingCapacity > 0));
  for (let i = 1; i < ranked.length; i++) {
    assert.ok(ranked[i - 1].mcdaScore >= ranked[i].mcdaScore);
  }
});
