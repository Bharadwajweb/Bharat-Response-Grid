import type {
  CycloneBasin,
  CycloneDataStatus,
  CycloneEventDetail,
  CycloneEventSummary,
  CycloneFeedProvenance,
  CycloneGeometry,
  CycloneHubAssessment,
  CycloneMethodology,
  CycloneOverviewResponse,
  CycloneRiskAssessment,
  CycloneSourceStatus,
} from '../../types/cyclone';
import { CYCLONE_COAST_HUBS, CYCLONE_DISCLAIMER } from '../../data/cycloneCoast';
import type { FeedProvenance, FeedResult } from './feeds/cache';
import { fetchGdacsCyclones, fetchGdacsGeometry, gdacsGeometryUrl, type GdacsEventRecord } from './feeds/gdacs';
import { fetchImd } from './feeds/imd';
import { fetchIncois } from './feeds/incois';
import {
  CYCLONE_RISK_THRESHOLDS,
  CYCLONE_RISK_WEIGHTS,
  basinOf,
  computeCycloneConfidence,
  distanceToRingKm,
  estimateHubExposedPopulation,
  haversineKm,
  isHubInScope,
  nearestCoastDistanceKm,
  nearestTrackPointKm,
  parseGdacsGeometry,
  scoreCycloneRisk,
  strongestSwathAt,
} from './cycloneEngine';

const INDIA_BASIN_BBOX = { latMin: -2, latMax: 34, lngMin: 45, lngMax: 102 };
const MAX_EVENTS = 6;
const GEOMETRY_CONCURRENCY = 3;

export const CYCLONE_METHODOLOGY: CycloneMethodology = {
  weights: { ...CYCLONE_RISK_WEIGHTS },
  riskThresholds: { ...CYCLONE_RISK_THRESHOLDS },
  notes: [
    'Exposure is screened at 60 curated Indian coastal hubs (ports, coastal cities and island hubs) using GDACS track, wind-swath and forecast-cone geometry.',
    'Wind swath exposure: a hub inside a GDACS 60, 90 or 120 km/h swath scores 25, 55 or 85 respectively (linear 40–200 km/h scale).',
    'Track proximity: distance to the nearest observed track position or the forecast uncertainty cone, scored 100 at 0 km down to 0 at 400 km.',
    'Coastal vulnerability is a transparent 0–1 planning heuristic built from shore type, low-lying or deltaic shoreline, island isolation and cyclone-prone coast.',
    'Population exposure uses the surrounding district population (Census 2011 planning reference) on a log scale: 1 lakh = 0 and 2 crore = 100.',
    'System severity uses the maximum sustained wind reported by GDACS (220 km/h = 100); the GDACS episode alert score is used only when wind speed is missing.',
    'Classification thresholds: Critical ≥ 75, High ≥ 55, Moderate ≥ 35, otherwise Low.',
    'Hubs inside a wind swath or within 600 km of the observed track or forecast cone are assessed; other hubs are reported as not assessed rather than low risk.',
    'When an input is missing its weight is removed and remaining weights are re-normalised. If every factor is missing no score is issued.',
    'Exposed population is a planning heuristic: up to 50% of district population inside a ≥120 km/h swath, 35% at ≥90 km/h, 20% at ≥60 km/h and up to 10% within 600 km outside swaths.',
  ],
};

function statusFrom(provenance: FeedProvenance, hasData: boolean): CycloneDataStatus {
  if (!hasData) return 'OFFLINE';
  if (provenance.freshness === 'stale') return 'STALE';
  return provenance.delivery === 'live' ? 'LIVE' : 'CACHED';
}

function toProvenance(provenance: FeedProvenance): CycloneFeedProvenance {
  return {
    provider: provenance.provider,
    product: provenance.product,
    sourceUrl: provenance.sourceUrl,
    retrievedAt: provenance.retrievedAt,
    dataTime: provenance.dataTime,
    freshness: provenance.freshness,
    delivery: provenance.delivery,
    ...(provenance.note ? { note: provenance.note } : {}),
  };
}

function eventKey(record: GdacsEventRecord): string {
  return `${record.eventid}-${record.episodeid}`;
}

function isIndiaRelevant(record: GdacsEventRecord): boolean {
  if (record.affectedCountries.includes('IND') || record.country === 'India') return true;
  const [lng, lat] = record.coordinates;
  return lat >= INDIA_BASIN_BBOX.latMin && lat <= INDIA_BASIN_BBOX.latMax && lng >= INDIA_BASIN_BBOX.lngMin && lng <= INDIA_BASIN_BBOX.lngMax;
}

function maxWindFrom(record: GdacsEventRecord): number | null {
  if (record.severityUnit && !/km\/h/i.test(record.severityUnit)) return null;
  if (record.severityText && !/wind/i.test(record.severityText)) return null;
  return record.severityValue;
}

function unassessedRisk(): CycloneRiskAssessment {
  return {
    score: null,
    level: 'unknown',
    label: 'Unknown',
    factors: [],
    missingInputs: [],
    weightsNormalised: false,
    summary: 'This coastal hub is outside the system’s wind swaths and more than 600 km from its track or forecast cone, so it is not assessed against this cyclone.',
  };
}

export function assessCoastalHubs(geometry: CycloneGeometry, record: GdacsEventRecord): CycloneHubAssessment[] {
  const maxWindKmh = maxWindFrom(record);

  const assessments = CYCLONE_COAST_HUBS.map<CycloneHubAssessment>((hub) => {
    const nearest = nearestTrackPointKm(hub.lat, hub.lng, geometry.track);
    const distanceToTrackKm = nearest ? Math.round(nearest.distanceKm * 10) / 10 : null;
    const coneDistance = geometry.cone ? distanceToRingKm(hub.lat, hub.lng, geometry.cone) : null;
    const distanceToConeKm = coneDistance === null ? null : Math.round(coneDistance * 10) / 10;
    const candidates = [distanceToTrackKm, distanceToConeKm].filter((value): value is number => value !== null);
    const distanceToInfluenceKm = candidates.length ? Math.min(...candidates) : null;

    const swath = strongestSwathAt(hub.lat, hub.lng, geometry.swaths);
    const windExposureKmh = swath ? swath.thresholdKmh : null;
    const inScope = isHubInScope(distanceToInfluenceKm, windExposureKmh !== null);

    const risk = inScope
      ? scoreCycloneRisk({
          windExposureKmh,
          distanceToInfluenceKm,
          coastalVulnerability: hub.coastalVulnerability,
          districtPopulation: hub.districtPopulation,
          eventMaxWindKmh: maxWindKmh,
          alertScore: record.alertscore,
        })
      : unassessedRisk();

    return {
      hub,
      inScope,
      distanceToTrackKm,
      distanceToConeKm,
      nearestTrackTime: nearest ? nearest.point.time : null,
      windExposureKmh,
      windSwathForecast: swath ? swath.forecast : false,
      risk,
      exposedPopulation: estimateHubExposedPopulation(hub.districtPopulation, windExposureKmh, distanceToInfluenceKm, inScope),
    };
  });

  return assessments.sort((a, b) => {
    if (a.inScope !== b.inScope) return a.inScope ? -1 : 1;
    const aScore = a.risk.score ?? -1;
    const bScore = b.risk.score ?? -1;
    if (aScore !== bScore) return bScore - aScore;
    return (a.distanceToTrackKm ?? Infinity) - (b.distanceToTrackKm ?? Infinity);
  });
}

function buildSummary(
  record: GdacsEventRecord,
  listProvenance: FeedProvenance,
  geometryProvenance: FeedProvenance | null,
  geometry: CycloneGeometry | null,
  assessments: CycloneHubAssessment[]
): CycloneEventSummary {
  const [lng, lat] = record.coordinates;
  const inScope = assessments.filter((item) => item.inScope);
  const scored = inScope.filter((item) => item.risk.score !== null);
  const peak = scored.length ? Math.max(...scored.map((item) => item.risk.score as number)) : null;
  return {
    id: eventKey(record),
    eventId: record.eventid,
    episodeId: record.episodeid,
    name: record.name,
    glide: record.glide,
    alertLevel: record.alertlevel,
    alertScore: record.alertscore,
    maxWindKmh: maxWindFrom(record),
    basin: basinOf(lat, lng) as CycloneBasin,
    country: record.country,
    affectedCountries: record.affectedCountries,
    fromDate: record.fromdate,
    toDate: record.todate,
    modifiedAt: record.datemodified,
    isCurrent: record.iscurrent,
    source: record.source,
    reportUrl: record.reportUrl,
    centroid: [lat, lng],
    distanceToCoastKm: nearestCoastDistanceKm(lat, lng),
    status: statusFrom(listProvenance, true),
    dataTime: listProvenance.dataTime,
    hasGeometry: Boolean(geometry),
    geometryStatus: geometryProvenance ? statusFrom(geometryProvenance, Boolean(geometry)) : 'OFFLINE',
    trackedPoints: geometry?.track.length ?? 0,
    peakHubRiskScore: peak,
    affectedHubs: inScope.length,
    exposedPopulation: inScope.reduce((sum, item) => sum + item.exposedPopulation, 0),
  };
}

async function buildEventDetail(record: GdacsEventRecord, listProvenance: FeedProvenance): Promise<CycloneEventDetail> {
  const geometryResult = await fetchGdacsGeometry('TC', record.eventid, record.episodeid);
  const geometry = geometryResult.data ? parseGdacsGeometry(geometryResult.data) : null;
  const assessments = geometry ? assessCoastalHubs(geometry, record) : [];
  const summary = buildSummary(record, listProvenance, geometryResult.provenance, geometry, assessments);

  const imdConfigured = Boolean(process.env.IMD_API_KEY && process.env.IMD_ACCESS_TOKEN && process.env.IMD_DISTRICT_ID);
  const confidence = computeCycloneConfidence({
    listStatus: summary.status,
    geometryAvailable: Boolean(geometry && (geometry.track.length > 0 || geometry.swaths.length > 0 || geometry.cone)),
    trackPoints: geometry?.track.length ?? 0,
    hasWindSwath: Boolean(geometry?.swaths.length),
    hasCone: Boolean(geometry?.cone),
    hubMetadataComplete: CYCLONE_COAST_HUBS.every((hub) => hub.districtPopulation > 0 && hub.coastalVulnerability > 0),
    imdConfigured,
    incoisConfigured: false,
  });

  return {
    event: summary,
    track: geometry?.track ?? [],
    swaths: geometry?.swaths ?? [],
    cone: geometry?.cone ?? null,
    assessments,
    confidence,
    provenance: {
      list: toProvenance(listProvenance),
      geometry: toProvenance(geometryResult.provenance),
    },
  };
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

function relevantEvents(list: FeedResult<GdacsEventRecord[]>): GdacsEventRecord[] {
  if (!list.data) return [];
  return [...list.data]
    .filter(isIndiaRelevant)
    .sort((a, b) => Date.parse(b.fromdate) - Date.parse(a.fromdate))
    .slice(0, MAX_EVENTS);
}

export async function getCycloneOverview(): Promise<CycloneOverviewResponse> {
  const list = await fetchGdacsCyclones();
  const records = relevantEvents(list);
  const details = await mapWithConcurrency(records, GEOMETRY_CONCURRENCY, (record) => buildEventDetail(record, list.provenance));
  const sources = await buildCycloneSources(list.provenance);

  return {
    status: 'success',
    generatedAt: new Date().toISOString(),
    events: details.map((detail) => detail.event),
    focusEventId: details[0]?.event.id ?? null,
    focusEvent: details[0] ?? null,
    sources,
    methodology: CYCLONE_METHODOLOGY,
    disclaimer: CYCLONE_DISCLAIMER,
  };
}

export async function getCycloneEvent(eventKeyInput: string): Promise<CycloneEventDetail | null> {
  const list = await fetchGdacsCyclones();
  if (!list.data) return null;
  const record = list.data.find((item) => eventKey(item) === eventKeyInput);
  if (!record) return null;
  return buildEventDetail(record, list.provenance);
}

async function buildCycloneSources(listProvenance?: FeedProvenance): Promise<CycloneSourceStatus[]> {
  const [listResult, imd, incois] = await Promise.all([
    listProvenance ? Promise.resolve({ provenance: listProvenance, data: [1] }) : fetchGdacsCyclones(),
    fetchImd(),
    fetchIncois(),
  ]);

  return [
    {
      name: 'GDACS (Global Disaster Alert and Coordination System)',
      product: 'Tropical cyclone event list, observed track, wind swaths and forecast cone',
      status: statusFrom(listResult.provenance, Boolean(listResult.data)),
      url: 'https://www.gdacs.org/',
      note: 'GDACS aggregates JTWC and RSMC tropical-cyclone geometry. Wind swaths are GDACS impact buffers, not IMD forecasts.',
    },
    {
      name: 'India Meteorological Department (IMD)',
      product: 'Cyclone and coastal weather warnings',
      status: statusFrom(imd.provenance, Boolean(imd.data)),
      url: 'https://mausam.imd.gov.in/',
      note: imd.provenance.note ?? 'IMD warning feed is configured.',
    },
    {
      name: 'INCOIS',
      product: 'Storm-surge and ocean-state advisories',
      status: statusFrom(incois.provenance, Boolean(incois.data)),
      url: 'https://incois.gov.in/',
      note: incois.provenance.note ?? 'INCOIS ocean advisory feed is configured.',
    },
  ];
}

export async function getCycloneSources(): Promise<CycloneSourceStatus[]> {
  return buildCycloneSources();
}

export function gdacsGeometrySource(eventId: number, episodeId: number): string {
  return gdacsGeometryUrl('TC', eventId, episodeId);
}

export function distanceBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return haversineKm(a.lat, a.lng, b.lat, b.lng);
}
