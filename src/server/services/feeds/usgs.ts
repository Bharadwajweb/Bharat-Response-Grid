import { createFeed, fetchSource } from './cache';
import type { EarthquakeEvent } from '../../../types';
import {
  EARTHQUAKE_HISTORY_DAYS,
  EARTHQUAKE_HISTORY_EVENT_LIMIT,
  EARTHQUAKE_HISTORY_MIN_MAGNITUDE,
  EARTHQUAKE_INDIA_BBOX,
} from '../earthquakeEngine';

const DAILY_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';
const FDSN_BASE_URL = 'https://earthquake.usgs.gov/fdsnws/event/1/query';
const SOURCE = 'USGS Earthquake Hazards Program';

function parseUsgsCollection(text: string): { events: EarthquakeEvent[]; generated: number } {
  const json = JSON.parse(text);
  if (json?.type !== 'FeatureCollection' || !Array.isArray(json.features) || !Number.isFinite(json.metadata?.generated)) {
    throw new Error('Invalid USGS response');
  }
  const events: EarthquakeEvent[] = json.features.flatMap((feature: any) => {
    const coordinates = feature.geometry?.coordinates;
    const p = feature.properties;
    if (typeof feature.id !== 'string' || !Array.isArray(coordinates) || coordinates.length < 3 || !coordinates.slice(0, 3).every(Number.isFinite) || !Number.isFinite(p?.mag) || !Number.isFinite(p?.time)) {
      return [];
    }
    return [
      {
        id: feature.id,
        place: typeof p.place === 'string' ? p.place : 'Unknown location',
        magnitude: p.mag,
        depthKm: coordinates[2],
        time: p.time,
        longitude: coordinates[0],
        latitude: coordinates[1],
        tsunami: p.tsunami === 1 ? 1 : 0,
        url: typeof p.url === 'string' && p.url.startsWith('https://earthquake.usgs.gov/') ? p.url : 'https://earthquake.usgs.gov',
        source: SOURCE,
      },
    ];
  });
  return { events, generated: json.metadata.generated };
}

export const fetchUsgs = createFeed<EarthquakeEvent[]>({
  provider: 'USGS',
  product: 'M2.5+ earthquakes in the past day',
  sourceUrl: DAILY_URL,
  ttlMs: 5 * 60_000,
  maxDataAgeMs: 15 * 60_000,
  async load() {
    const { events, generated } = parseUsgsCollection(await fetchSource(DAILY_URL));
    return { data: events, dataTime: new Date(generated).toISOString() };
  },
});

/** India-region M4.5+ catalog for the trailing 30 days (USGS FDSN event web service, GeoJSON). */
function historyQueryUrl(now: Date = new Date()): string {
  const b = EARTHQUAKE_INDIA_BBOX;
  const starttime = new Date(now.getTime() - EARTHQUAKE_HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10);
  const endtime = now.toISOString().slice(0, 10);
  return (
    `${FDSN_BASE_URL}?format=geojson&starttime=${starttime}&endtime=${endtime}` +
    `&minmagnitude=${EARTHQUAKE_HISTORY_MIN_MAGNITUDE}&minlatitude=${b.latMin}&maxlatitude=${b.latMax}` +
    `&minlongitude=${b.lngMin}&maxlongitude=${b.lngMax}&orderby=time&limit=${EARTHQUAKE_HISTORY_EVENT_LIMIT}`
  );
}

export const fetchUsgsHistory = createFeed<EarthquakeEvent[]>({
  provider: 'USGS FDSN',
  product: `M${EARTHQUAKE_HISTORY_MIN_MAGNITUDE}+ earthquakes, past ${EARTHQUAKE_HISTORY_DAYS} days, India-region box (${EARTHQUAKE_INDIA_BBOX.latMin}–${EARTHQUAKE_INDIA_BBOX.latMax}°N, ${EARTHQUAKE_INDIA_BBOX.lngMin}–${EARTHQUAKE_INDIA_BBOX.lngMax}°E)`,
  sourceUrl: FDSN_BASE_URL,
  ttlMs: 30 * 60_000,
  maxDataAgeMs: 60 * 60_000,
  async load() {
    const { events, generated } = parseUsgsCollection(await fetchSource(historyQueryUrl()));
    return { data: events, dataTime: new Date(generated).toISOString() };
  },
});
