import { config } from '../config.js';
import type { FeedStatus } from '../types.js';

export interface IntelligenceFeedFallback {
  source: string;
  feed_status: FeedStatus;
  observed_at: null;
  ingested_at: string;
  age_seconds: null;
  confidence_score: number;
  source_url: string;
  license_note: string;
  is_available: false;
  error: string;
  validation_errors: string[];
  records: [];
}

export async function proxyFeedFromIntelligence(
  source: string,
  lat: number,
  lng: number,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const target = `${config.intelligenceApiUrl}/api/v1/feeds/${encodeURIComponent(source)}?lat=${lat}&lng=${lng}`;
    const res = await fetch(target, { signal: controller.signal });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    const fallback: IntelligenceFeedFallback = {
      source,
      feed_status: 'OFFLINE',
      observed_at: null,
      ingested_at: new Date().toISOString(),
      age_seconds: null,
      confidence_score: 0,
      source_url: config.intelligenceApiUrl,
      license_note: 'Intelligence service unavailable',
      is_available: false,
      error: err instanceof Error ? err.message : 'Intelligence service unreachable',
      validation_errors: [],
      records: [],
    };
    return { ok: false, status: 503, data: fallback };
  } finally {
    clearTimeout(timer);
  }
}

export async function proxyRiskAssessment(body: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${config.intelligenceApiUrl}/api/v1/risk/assess`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: {
        error: 'Intelligence risk engine offline',
        detail: err instanceof Error ? err.message : 'Connection failed',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function proxyEvacuationRoute(body: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${config.intelligenceApiUrl}/api/v1/routing/evacuate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: {
        engine: 'offline',
        route_verification_status: 'UNVERIFIED',
        road_conditions_verified: false,
        warning:
          'UNVERIFIED / OFFLINE: Evacuation routing engine is unreachable. Do not dispatch without manual road verification.',
        distance_km: null,
        duration_min: null,
        coordinates: [],
        hazard_conflicts: [],
        detail: err instanceof Error ? err.message : 'Connection failed',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function proxyShelterAllocation(body: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${config.intelligenceApiUrl}/api/v1/evacuation/allocate-shelters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: {
        error: 'Shelter allocation MCDA engine offline',
        detail: err instanceof Error ? err.message : 'Connection failed',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function proxyIntelligencePost(
  path: string,
  body: unknown,
  offlineReason: string,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${config.intelligenceApiUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: {
        feed_status: 'OFFLINE',
        error: offlineReason,
        detail: err instanceof Error ? err.message : 'Connection failed',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

