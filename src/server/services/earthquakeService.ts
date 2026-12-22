// BRG visualizes observed seismic events; it does not predict earthquakes.
import type { EarthquakeEvent } from '../../types';
import type {
  EarthquakeDataStatus,
  EarthquakeEventAssessment,
  EarthquakeMethodology,
  EarthquakeOverviewResponse,
  EarthquakeSourceStatus,
} from '../../types/earthquake';
import { EARTHQUAKE_DISCLAIMER, EARTHQUAKE_SETTLEMENTS } from '../../data/earthquakeExposure';
import type { FeedProvenance } from './feeds/cache';
import { fetchUsgs, fetchUsgsHistory } from './feeds/usgs';
import {
  EARTHQUAKE_EXPOSURE_RADIUS_KM,
  EARTHQUAKE_HISTORY_DAYS,
  EARTHQUAKE_HISTORY_EVENT_LIMIT,
  EARTHQUAKE_HISTORY_MIN_MAGNITUDE,
  EARTHQUAKE_IMPACT_THRESHOLDS,
  EARTHQUAKE_IMPACT_WEIGHTS,
  EARTHQUAKE_REGION_ATTRIBUTION_KM,
  EARTHQUAKE_TOP_EXPOSED_LIMIT,
  EARTHQUAKE_TOP_HISTORY_EVENTS,
  assessEarthquakeEvent,
  computeEarthquakeConfidence,
  dailyActivity,
  depthCounts,
  inIndiaEarthquakeBbox,
  magnitudeBins,
  regionActivity,
  summarizeDepths,
} from './earthquakeEngine';

export const EARTHQUAKE_METHODOLOGY: EarthquakeMethodology = {
  weights: { ...EARTHQUAKE_IMPACT_WEIGHTS },
  impactThresholds: { ...EARTHQUAKE_IMPACT_THRESHOLDS },
  model: {
    intensity: 'MMI = 1.5·M − 1.8·log10(R) + 0.4, where R is hypocentral distance in km (√(epicentral distance² + depth²), minimum 5 km), clamped to MMI 1–12.',
    energy: 'log10(E [J]) = 4.8 + 1.5·M (Gutenberg–Richter energy–magnitude relation); TNT equivalent = E ÷ 4.184×10⁹ J per ton.',
  },
  historyWindowDays: EARTHQUAKE_HISTORY_DAYS,
  historyMinimumMagnitude: EARTHQUAKE_HISTORY_MIN_MAGNITUDE,
  exposureRadiusKm: EARTHQUAKE_EXPOSURE_RADIUS_KM,
  topExposedLimit: EARTHQUAKE_TOP_EXPOSED_LIMIT,
  notes: [
    'Events are observed USGS earthquake solutions only. BRG does not predict earthquakes and no score is a forecast.',
    'The India-region screening box is 6–38°N, 68–98°E — the same reference box used by the other BRG hazard modules. It includes neighbouring seismic belts such as the Hindu Kush, Nepal and Myanmar.',
    'Intensity at each reference city uses a simplified attenuation relation. It is planning-grade screening, not a ShakeMap, USGS PAGER loss estimate or IMD intensity report.',
    'Depth bands are operational screening bands: shallow ≤ 35 km, intermediate 35–70 km, deep > 70 km. Seismological conventions differ (shallow is often defined as 0–70 km).',
    'Impact score weights: population exposure 35%, magnitude 30%, seismic zone 20%, depth 15%. Missing inputs are removed and remaining weights re-normalised; if every factor is missing no score is issued.',
    'Exposed population sums Census 2011 city populations of reference cities within 500 km modelled at MMI V or above (strong shaking = MMI VI or above). It is not a census-tract exposure count.',
    'Seismic zones are approximate city-level IS 1893 (Part 1):2016 Annex E references — cities near a zone boundary should adopt the higher zone.',
    `Thirty-day statistics use USGS FDSN M${EARTHQUAKE_HISTORY_MIN_MAGNITUDE}+ events in the India-region box (up to the ${EARTHQUAKE_HISTORY_EVENT_LIMIT} most recent). They describe observed seismicity only; a quiet or active month is not a forecast.`,
  ],
};

function statusFrom(provenance: FeedProvenance, hasData: boolean): EarthquakeDataStatus {
  if (!hasData) return 'OFFLINE';
  if (provenance.freshness === 'stale') return 'STALE';
  return provenance.delivery === 'live' ? 'LIVE' : 'CACHED';
}

function compareEvents(a: EarthquakeEventAssessment, b: EarthquakeEventAssessment): number {
  const aScore = a.impact.score ?? -1;
  const bScore = b.impact.score ?? -1;
  if (aScore !== bScore) return bScore - aScore;
  if (a.magnitude !== b.magnitude) return b.magnitude - a.magnitude;
  return b.time - a.time;
}

function buildSources(provenance: { daily?: FeedProvenance; history?: FeedProvenance }): EarthquakeSourceStatus[] {
  const empty: FeedProvenance = { provider: '', product: '', sourceUrl: '', retrievedAt: null, dataTime: null, servedAt: new Date().toISOString(), freshness: 'unavailable', delivery: 'unavailable' };
  const daily = provenance.daily ?? empty;
  const history = provenance.history ?? empty;
  return [
    {
      name: 'USGS Earthquake Hazards Program',
      product: 'M2.5+ earthquakes, past day — GeoJSON summary feed',
      status: statusFrom(daily, Boolean(provenance.daily)),
      url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php',
      note: 'Global observed earthquake solutions. Absence of an event does not mean no seismic activity occurred.',
    },
    {
      name: 'USGS FDSN Event Web Service',
      product: `M${EARTHQUAKE_HISTORY_MIN_MAGNITUDE}+ earthquakes, past ${EARTHQUAKE_HISTORY_DAYS} days, India-region box (6–38°N, 68–98°E)`,
      status: statusFrom(history, Boolean(provenance.history)),
      url: 'https://earthquake.usgs.gov/fdsnws/event/1/',
      note: `Reviewed catalog solutions, up to the ${EARTHQUAKE_HISTORY_EVENT_LIMIT} most recent events. Used for observed seismicity analytics only.`,
    },
  ];
}

export async function fetchLiveEarthquakes(minMagnitude = 2.5) {
  const result = await fetchUsgs();
  if (!result.data) throw new Error('USGS feed unavailable');
  const events = result.data.filter((event) => event.magnitude >= Math.max(2.5, minMagnitude));
  return {
    events,
    source: result.provenance.delivery === 'live' && result.provenance.freshness === 'fresh' ? ('LIVE' as const) : ('CACHED' as const),
    lastUpdated: result.provenance.retrievedAt!,
    totalObserved: events.length,
    maxMagnitude: Math.max(0, ...events.map((event) => event.magnitude)),
    regionalAlertCount: events.filter((event) => event.latitude >= 0 && event.latitude <= 40 && event.longitude >= 65 && event.longitude <= 100).length,
    disclaimer: 'USGS observed earthquake events only. Earthquakes cannot be predicted.',
    provenance: result.provenance,
  };
}

export async function getEarthquakeSources(): Promise<EarthquakeSourceStatus[]> {
  const [dailyFeed, historyFeed] = await Promise.all([fetchUsgs(), fetchUsgsHistory()]);
  return buildSources({ daily: dailyFeed.provenance, history: historyFeed.provenance });
}

export async function getEarthquakeOverview(): Promise<EarthquakeOverviewResponse> {
  const [dailyFeed, historyFeed] = await Promise.all([fetchUsgs(), fetchUsgsHistory()]);

  const feedStatus = statusFrom(dailyFeed.provenance, Boolean(dailyFeed.data));
  const historyStatus = statusFrom(historyFeed.provenance, Boolean(historyFeed.data));

  const dailyEvents: EarthquakeEvent[] = dailyFeed.data ?? [];
  const regionEvents = dailyEvents.filter((event) => inIndiaEarthquakeBbox(event.latitude, event.longitude));
  const events = regionEvents.map((event) => assessEarthquakeEvent(event, EARTHQUAKE_SETTLEMENTS, 'daily')).sort(compareEvents);

  const historyEvents: EarthquakeEvent[] = historyFeed.data ?? [];
  const historyAssessments = historyEvents.map((event) => assessEarthquakeEvent(event, EARTHQUAKE_SETTLEMENTS, 'history'));
  const historyByMagnitude = [...historyAssessments].sort((a, b) => b.magnitude - a.magnitude || b.time - a.time);
  const depths = summarizeDepths(historyEvents);
  const daily = dailyActivity(historyEvents, EARTHQUAKE_HISTORY_DAYS, Date.now());
  const todayCount = daily.length ? daily[daily.length - 1].count : 0;
  const dailyAverage = historyEvents.length / EARTHQUAKE_HISTORY_DAYS;
  const settlementsComplete = EARTHQUAKE_SETTLEMENTS.every(
    (settlement) => settlement.population > 0 && [2, 3, 4, 5].includes(settlement.seismicZone)
  );

  return {
    status: 'success',
    generatedAt: new Date().toISOString(),
    feed: {
      status: feedStatus,
      dataTime: dailyFeed.provenance.dataTime,
      retrievedAt: dailyFeed.provenance.retrievedAt,
      totalGlobal: dailyEvents.length,
      inRegion: regionEvents.length,
      maxMagnitude: regionEvents.length ? Math.max(...regionEvents.map((event) => event.magnitude)) : null,
    },
    events,
    history: {
      status: historyStatus,
      dataTime: historyFeed.provenance.dataTime,
      windowDays: EARTHQUAKE_HISTORY_DAYS,
      minimumMagnitude: EARTHQUAKE_HISTORY_MIN_MAGNITUDE,
      eventLimit: EARTHQUAKE_HISTORY_EVENT_LIMIT,
      total: historyEvents.length,
      largest: historyByMagnitude[0] ?? null,
      meanDepthKm: depths.meanDepthKm,
      medianDepthKm: depths.medianDepthKm,
      depthCounts: depthCounts(historyEvents),
      magnitudeBins: magnitudeBins(historyEvents),
      daily,
      dailyAverage: Number(dailyAverage.toFixed(2)),
      todayCount,
      activityRatio: dailyAverage > 0 ? Number((todayCount / dailyAverage).toFixed(2)) : null,
      regionActivity: regionActivity(historyEvents, EARTHQUAKE_SETTLEMENTS, EARTHQUAKE_REGION_ATTRIBUTION_KM),
      topEvents: historyByMagnitude.slice(0, EARTHQUAKE_TOP_HISTORY_EVENTS),
    },
    confidence: computeEarthquakeConfidence({
      feedStatus,
      historyStatus,
      inRegionCount: regionEvents.length,
      historyTotal: historyEvents.length,
      settlementsComplete,
    }),
    sources: buildSources({ daily: dailyFeed.provenance, history: historyFeed.provenance }),
    methodology: EARTHQUAKE_METHODOLOGY,
    disclaimer: EARTHQUAKE_DISCLAIMER,
  };
}
