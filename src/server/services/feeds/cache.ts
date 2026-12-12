export type Freshness = 'fresh' | 'stale' | 'unknown' | 'unavailable';
export type FeedProvenance = {
  provider: string;
  product: string;
  sourceUrl: string;
  retrievedAt: string | null;
  dataTime: string | null;
  servedAt: string;
  freshness: Freshness;
  delivery: 'live' | 'cache' | 'unavailable';
  note?: string;
};
export type FeedResult<T> = { data: T | null; provenance: FeedProvenance };
type FeedPayload<T> = { data: T; dataTime: string | null };
type Entry<T> = FeedPayload<T> & { retrievedAt: number };

type FeedOptions<T> = {
  provider: string;
  product: string;
  sourceUrl: string;
  ttlMs: number;
  maxDataAgeMs: number;
  load: () => Promise<FeedPayload<T>>;
};

export function createFeed<T>(options: FeedOptions<T>) {
  let cached: Entry<T> | undefined;
  let pending: Promise<FeedResult<T>> | undefined;
  let retryAfter = 0;
  const result = (entry: Entry<T> | undefined, delivery: FeedProvenance['delivery'], failed = false): FeedResult<T> => {
    const now = Date.now();
    const dataTime = entry?.dataTime ? Date.parse(entry.dataTime) : NaN;
    const freshness: Freshness = !entry ? 'unavailable' : failed || now - entry.retrievedAt > options.ttlMs || (Number.isFinite(dataTime) && (dataTime > now + 300_000 || now - dataTime > options.maxDataAgeMs)) ? 'stale' : Number.isFinite(dataTime) ? 'fresh' : 'unknown';
    return {
      data: entry?.data ?? null,
      provenance: { provider: options.provider, product: options.product, sourceUrl: options.sourceUrl, retrievedAt: entry ? new Date(entry.retrievedAt).toISOString() : null, dataTime: entry?.dataTime ?? null, servedAt: new Date(now).toISOString(), freshness, delivery, ...(failed ? { note: 'Source unavailable; cached data may be out of date.' } : {}) },
    };
  };
  return async (): Promise<FeedResult<T>> => {
    if (cached && Date.now() - cached.retrievedAt < options.ttlMs) return result(cached, 'cache');
    if (Date.now() < retryAfter) return result(cached, cached ? 'cache' : 'unavailable', true);
    if (pending) return pending;
    pending = (async () => {
      try {
        const payload = await options.load();
        cached = { ...payload, retrievedAt: Date.now() };
        return result(cached, 'live');
      } catch {
        retryAfter = Date.now() + 30_000;
        return result(cached, cached ? 'cache' : 'unavailable', true);
      }
    })();
    try { return await pending; } finally { pending = undefined; }
  };
}

export async function fetchSource(url: string, init?: RequestInit): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, redirect: 'error' });
    if (!response.ok || !response.body || Number(response.headers.get('content-length') || 0) > 4_000_000) throw new Error('Upstream request failed');
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4_000_000) { await reader.cancel(); throw new Error('Upstream response too large'); }
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally { clearTimeout(timeout); }
}

export function unavailable(provider: string, product: string, sourceUrl: string, note: string): FeedResult<never> {
  return { data: null, provenance: { provider, product, sourceUrl, retrievedAt: null, dataTime: null, servedAt: new Date().toISOString(), freshness: 'unavailable', delivery: 'unavailable', note } };
}
