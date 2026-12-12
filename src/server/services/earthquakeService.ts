// BRG visualizes observed seismic events; it does not predict earthquakes.
import { fetchUsgs } from './feeds/usgs';

export async function fetchLiveEarthquakes(minMagnitude = 2.5) {
  const result = await fetchUsgs();
  if (!result.data) throw new Error('USGS feed unavailable');
  const events = result.data.filter((event) => event.magnitude >= Math.max(2.5, minMagnitude));
  return {
    events,
    source: result.provenance.delivery === 'live' && result.provenance.freshness === 'fresh' ? 'LIVE' as const : 'CACHED' as const,
    lastUpdated: result.provenance.retrievedAt!,
    totalObserved: events.length,
    maxMagnitude: Math.max(0, ...events.map((event) => event.magnitude)),
    regionalAlertCount: events.filter((event) => event.latitude >= 0 && event.latitude <= 40 && event.longitude >= 65 && event.longitude <= 100).length,
    disclaimer: 'USGS observed earthquake events only. Earthquakes cannot be predicted.',
    provenance: result.provenance,
  };
}
