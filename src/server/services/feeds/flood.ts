import { createFeed, fetchSource } from './cache';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface FloodRainfallSeries {
  time: string[];
  precipitation: number[];
  dataTime: string | null;
}

export interface FloodDischargeSeries {
  time: string[];
  discharge: (number | null)[];
  dataTime: string | null;
}

export interface FloodElevationReading {
  elevationM: number;
  dataTime: null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

// Upstream grids occasionally drop one request in a burst of station lookups; one short retry
// keeps a single transient failure from blanking a station's factor for the whole TTL window.
async function loadJsonWithRetry(url: string): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return JSON.parse(await fetchSource(url));
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Upstream request failed');
}

export function istDateKey(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function localHourToIso(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('Invalid hourly timestamp');
  const parsed = new Date(`${value}:00+05:30`);
  if (!Number.isFinite(parsed.getTime())) throw new Error('Invalid hourly timestamp');
  return parsed.toISOString();
}

export function parseOpenMeteoRainfall(json: unknown, now: Date = new Date()): FloodRainfallSeries {
  const hourly = (json as { hourly?: { time?: unknown; precipitation?: unknown } } | null)?.hourly;
  if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.precipitation)) throw new Error('Invalid rainfall response');
  if (hourly.time.length !== hourly.precipitation.length || hourly.time.length < 120) throw new Error('Incomplete rainfall series');
  const time: string[] = [];
  const precipitation: number[] = [];
  for (let i = 0; i < hourly.time.length; i++) {
    const mm = hourly.precipitation[i];
    if (typeof mm !== 'number' || !Number.isFinite(mm) || mm < 0 || mm > 500) throw new Error('Invalid precipitation value');
    time.push(localHourToIso(hourly.time[i]));
    precipitation.push(round1(mm));
  }
  for (let i = 1; i < time.length; i++) {
    if (Date.parse(time[i]) <= Date.parse(time[i - 1])) throw new Error('Rainfall timestamps are not ascending');
  }
  let cursor = -1;
  for (let i = 0; i < time.length; i++) {
    if (Date.parse(time[i]) <= now.getTime()) cursor = i;
  }
  if (cursor < 72 || time.length - cursor - 1 < 24) throw new Error('Rainfall series does not cover the required window');
  return { time, precipitation, dataTime: time[cursor] };
}

export function parseOpenMeteoDischarge(json: unknown, now: Date = new Date()): FloodDischargeSeries {
  const daily = (json as { daily?: { time?: unknown; river_discharge?: unknown } } | null)?.daily;
  if (!daily || !Array.isArray(daily.time) || !Array.isArray(daily.river_discharge)) throw new Error('Invalid discharge response');
  if (daily.time.length !== daily.river_discharge.length || daily.time.length < 8) throw new Error('Incomplete discharge series');
  const time: string[] = [];
  const discharge: (number | null)[] = [];
  for (let i = 0; i < daily.time.length; i++) {
    const day = daily.time[i];
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(`${day}T00:00:00Z`))) throw new Error('Invalid discharge date');
    const value = daily.river_discharge[i];
    if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 200000)) throw new Error('Invalid discharge value');
    time.push(day);
    discharge.push(value === null ? null : round1(value));
  }
  for (let i = 1; i < time.length; i++) {
    if (time[i] <= time[i - 1]) throw new Error('Discharge dates are not ascending');
  }
  const today = istDateKey(now);
  return { time, discharge, dataTime: `${today}T00:00:00+05:30` };
}

export function parseOpenMeteoElevation(json: unknown): FloodElevationReading {
  const elevation = (json as { elevation?: unknown } | null)?.elevation;
  if (!Array.isArray(elevation) || typeof elevation[0] !== 'number' || !Number.isFinite(elevation[0]) || elevation[0] < -500 || elevation[0] > 9000) {
    throw new Error('Invalid elevation response');
  }
  return { elevationM: Math.round(elevation[0]), dataTime: null };
}

const rainfallFeeds = new Map<string, ReturnType<typeof makeRainfallFeed>>();
function makeRainfallFeed(lat: number, lng: number) {
  const sourceUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=precipitation&past_days=8&forecast_days=3&timezone=Asia%2FKolkata`;
  return createFeed({
    provider: 'Open-Meteo',
    product: 'Modelled hourly precipitation (observed analysis + forecast)',
    sourceUrl,
    ttlMs: 10 * 60_000,
    maxDataAgeMs: 3 * 60 * 60_000,
    async load() {
      const parsed = parseOpenMeteoRainfall(await loadJsonWithRetry(sourceUrl));
      return { data: parsed, dataTime: parsed.dataTime };
    },
  });
}

export function fetchFloodRainfall(lat: number, lng: number) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (!rainfallFeeds.has(key)) rainfallFeeds.set(key, makeRainfallFeed(Number(lat.toFixed(4)), Number(lng.toFixed(4))));
  return rainfallFeeds.get(key)!();
}

const dischargeFeeds = new Map<string, ReturnType<typeof makeDischargeFeed>>();
function makeDischargeFeed(lat: number, lng: number) {
  const sourceUrl = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lng}&daily=river_discharge&past_days=7&forecast_days=7&timezone=Asia%2FKolkata`;
  return createFeed({
    provider: 'Open-Meteo GloFAS',
    product: 'Modelled river discharge (daily, GloFAS)',
    sourceUrl,
    ttlMs: 30 * 60_000,
    maxDataAgeMs: 36 * 60 * 60_000,
    async load() {
      const parsed = parseOpenMeteoDischarge(await loadJsonWithRetry(sourceUrl));
      return { data: parsed, dataTime: parsed.dataTime };
    },
  });
}

export function fetchFloodDischarge(lat: number, lng: number) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (!dischargeFeeds.has(key)) dischargeFeeds.set(key, makeDischargeFeed(Number(lat.toFixed(4)), Number(lng.toFixed(4))));
  return dischargeFeeds.get(key)!();
}

const elevationFeeds = new Map<string, ReturnType<typeof makeElevationFeed>>();
function makeElevationFeed(lat: number, lng: number) {
  const sourceUrl = `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lng}`;
  return createFeed({
    provider: 'Open-Meteo',
    product: 'Terrain elevation (Copernicus DEM 90 m)',
    sourceUrl,
    ttlMs: 24 * 60 * 60_000,
    maxDataAgeMs: 30 * 24 * 60 * 60_000,
    async load() {
      const parsed = parseOpenMeteoElevation(await loadJsonWithRetry(sourceUrl));
      return { data: parsed, dataTime: parsed.dataTime };
    },
  });
}

export function fetchFloodElevation(lat: number, lng: number) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (!elevationFeeds.has(key)) elevationFeeds.set(key, makeElevationFeed(Number(lat.toFixed(4)), Number(lng.toFixed(4))));
  return elevationFeeds.get(key)!();
}
