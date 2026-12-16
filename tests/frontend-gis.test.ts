import assert from 'node:assert/strict';
import test from 'node:test';
import { clusterIncidents, haversineKm, rankSheltersLocally } from '../src/utils/gisMath.ts';
import { MOCK_INCIDENTS } from '../src/data/incidents.ts';
import { MOCK_SHELTERS } from '../src/data/mockData.ts';
import { loadOperationalSnapshot, saveOperationalSnapshot } from '../src/utils/offlineStore.ts';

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

test('offlineStore persists and retrieves operational emergency snapshot', () => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
  };

  const saved = saveOperationalSnapshot({
    incidents: MOCK_INCIDENTS,
    shelters: MOCK_SHELTERS,
    hospitals: [],
    roadClosures: [],
    capAlerts: [],
  });
  const loaded = loadOperationalSnapshot();
  assert.ok(loaded);
  assert.equal(loaded.savedAt, saved.savedAt);
  assert.equal(loaded.incidents.length, MOCK_INCIDENTS.length);
  assert.equal(loaded.shelters.length, MOCK_SHELTERS.length);
});

