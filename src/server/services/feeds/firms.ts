import { createFeed, fetchSource, unavailable } from './cache';

const sourceUrl = 'https://firms.modaps.eosdis.nasa.gov/api/area/';
const fetchConfiguredFirms = createFeed<Record<string, string>[]>({
  provider: 'NASA FIRMS', product: 'VIIRS NOAA-20 near-real-time detections, India bounding box', sourceUrl, ttlMs: 15 * 60_000, maxDataAgeMs: 48 * 60 * 60_000,
  async load() {
    const key = process.env.FIRMS_MAP_KEY;
    if (!key || !/^[a-zA-Z0-9]{16,128}$/.test(key)) throw new Error('FIRMS key unavailable');
    const text = await fetchSource(`https://firms.modaps.eosdis.nasa.gov/api/area/csv/${key}/VIIRS_NOAA20_NRT/68,6,98,38/1`);
    const lines = text.trim().split(/\r?\n/);
    const headers = lines[0]?.split(',');
    if (!headers?.includes('latitude') || !headers.includes('longitude') || !headers.includes('acq_date') || !headers.includes('acq_time')) throw new Error('Invalid FIRMS CSV');
    const data = lines.slice(1).filter(Boolean).map((line) => {
      const fields = line.split(',');
      if (fields.length !== headers.length || fields.some((v) => v.includes('"'))) throw new Error('Unsupported FIRMS CSV row');
      return Object.fromEntries(headers.map((header, i) => [header, fields[i]]));
    });
    const times = data.map((row) => Date.parse(`${row.acq_date}T${row.acq_time.padStart(4, '0').slice(0, 2)}:${row.acq_time.padStart(4, '0').slice(2)}:00Z`)).filter(Number.isFinite);
    return { data, dataTime: times.length ? new Date(times.reduce((latest, time) => Math.max(latest, time), 0)).toISOString() : null };
  },
});
export async function fetchFirms() {
  if (!process.env.FIRMS_MAP_KEY) return unavailable('NASA FIRMS', 'VIIRS NOAA-20 near-real-time detections, India bounding box', sourceUrl, 'A NASA FIRMS MAP_KEY is required.');
  return fetchConfiguredFirms();
}

export const FIRMS_SOUTH_ASIA_CSV_URL =
  'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_South_Asia_24h.csv';

const fetchFirmsSouthAsiaCsv = createFeed<Record<string, string>[]>({
  provider: 'NASA FIRMS',
  product: 'NOAA-20 VIIRS C2 active fire detections — South Asia 24h CSV snapshot',
  sourceUrl: FIRMS_SOUTH_ASIA_CSV_URL,
  ttlMs: 15 * 60_000,
  maxDataAgeMs: 36 * 60 * 60_000,
  async load() {
    const text = await fetchSource(FIRMS_SOUTH_ASIA_CSV_URL);
    const lines = text.trim().split(/\r?\n/);
    const headers = lines[0]?.split(',');
    const required = ['latitude', 'longitude', 'acq_date', 'acq_time', 'confidence', 'frp', 'daynight'];
    if (!headers || !required.every((column) => headers.includes(column))) throw new Error('Invalid FIRMS CSV');
    const rows: Record<string, string>[] = [];
    let latest = NaN;
    for (const line of lines.slice(1)) {
      if (!line.trim()) continue;
      const fields = line.split(',');
      if (fields.length !== headers.length || fields.some((value) => value.includes('"'))) continue;
      const row = Object.fromEntries(headers.map((header, index) => [header, fields[index]]));
      const time = String(row.acq_time ?? '').padStart(4, '0');
      const acquired = Date.parse(`${row.acq_date}T${time.slice(0, 2)}:${time.slice(2)}:00Z`);
      if (Number.isFinite(acquired)) latest = Number.isFinite(latest) ? Math.max(latest, acquired) : acquired;
      rows.push(row);
    }
    return { data: rows, dataTime: Number.isFinite(latest) ? new Date(latest).toISOString() : null };
  },
});

export function fetchFirmsHotspotCsv() {
  return fetchFirmsSouthAsiaCsv();
}
