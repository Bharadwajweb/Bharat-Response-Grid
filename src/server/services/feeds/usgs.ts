import { createFeed, fetchSource } from './cache';
import type { EarthquakeEvent } from '../../database/db';

const URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';
export const fetchUsgs = createFeed<EarthquakeEvent[]>({
  provider: 'USGS', product: 'M2.5+ earthquakes in the past day', sourceUrl: URL, ttlMs: 5 * 60_000, maxDataAgeMs: 15 * 60_000,
  async load() {
    const json = JSON.parse(await fetchSource(URL));
    if (json?.type !== 'FeatureCollection' || !Array.isArray(json.features) || !Number.isFinite(json.metadata?.generated)) throw new Error('Invalid USGS response');
    const events: EarthquakeEvent[] = json.features.flatMap((feature: any) => {
      const coordinates = feature.geometry?.coordinates;
      const p = feature.properties;
      if (typeof feature.id !== 'string' || !Array.isArray(coordinates) || coordinates.length < 3 || !coordinates.slice(0, 3).every(Number.isFinite) || !Number.isFinite(p?.mag) || !Number.isFinite(p?.time)) return [];
      return [{ id: feature.id, place: typeof p.place === 'string' ? p.place : 'Unknown location', magnitude: p.mag, depthKm: coordinates[2], time: p.time, longitude: coordinates[0], latitude: coordinates[1], tsunami: p.tsunami === 1 ? 1 : 0, url: typeof p.url === 'string' && p.url.startsWith('https://earthquake.usgs.gov/') ? p.url : 'https://earthquake.usgs.gov', source: 'USGS Earthquake Hazards Program' }];
    });
    return { data: events, dataTime: new Date(json.metadata.generated).toISOString() };
  },
});
