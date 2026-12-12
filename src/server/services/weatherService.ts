import { fetchOpenMeteo } from './feeds/open-meteo';
export { MONITORED_REGIONS } from './feeds/open-meteo';

export async function fetchLiveWeather(regionKey = 'visakhapatnam') {
  const result = await fetchOpenMeteo(regionKey);
  if (!result.data) throw new Error('Open-Meteo feed unavailable');
  return {
    ...result.data,
    source: result.provenance.delivery === 'live' && result.provenance.freshness === 'fresh' ? 'LIVE' as const : 'CACHED' as const,
    lastUpdated: result.provenance.retrievedAt!,
    provenance: result.provenance,
  };
}
