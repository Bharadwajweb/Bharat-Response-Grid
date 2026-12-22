import type {
  FireCluster,
  FireClusterDraft,
  FireDataStatus,
  FireEventSummary,
  FireHotspot,
  FireMethodology,
  FireOverviewResponse,
  FireSourceStatus,
} from '../../types/fire';
import { FIRE_DISCLAIMER, FIRE_SETTLEMENTS } from '../../data/fireSettlements';
import type { FeedProvenance } from './feeds/cache';
import { fetchFirmsHotspotCsv } from './feeds/firms';
import { fetchGdacsFires, type GdacsEventRecord } from './feeds/gdacs';
import {
  FIRE_CLUSTER_CELL_DEG,
  FIRE_HOTSPOT_POINT_LIMIT,
  FIRE_RISK_THRESHOLDS,
  FIRE_RISK_WEIGHTS,
  FIRE_TOP_CLUSTER_LIMIT,
  clusterHotspots,
  computeFireConfidence,
  inIndiaFireBbox,
  nearestSettlement,
  parseFirmsDetections,
  scoreFireRisk,
  temporalAnalysis,
} from './fireEngine';

export const FIRE_METHODOLOGY: FireMethodology = {
  weights: { ...FIRE_RISK_WEIGHTS },
  riskThresholds: { ...FIRE_RISK_THRESHOLDS },
  clusterCellDegrees: FIRE_CLUSTER_CELL_DEG,
  topClusterLimit: FIRE_TOP_CLUSTER_LIMIT,
  notes: [
    'Hotspots are NASA FIRMS NOAA-20 VIIRS C2 24-hour South Asia CSV detections inside the India bounding box (6–38°N, 68–98°E). A thermal anomaly is not a confirmed wildfire and may reflect agricultural burning, industrial heat or false positives.',
    'Detections are grouped into hotspot clusters by 0.25° grid cell (~28 km), which keeps clusters local and avoids chaining across long burning belts.',
    'Fire intensity: peak fire radiative power 40 MW = 100. Cluster size: 25 detections = 100. Detection confidence: VIIRS high = 100, nominal = 60, low = 30, averaged across the cluster.',
    'Settlement proximity: straight-line distance to the nearest reference city, scored 100 at 0 km down to 0 at 200 km. Population exposure: Census 2011 city population on a log scale (1 lakh = 0, 2 crore = 100).',
    'Classification thresholds: Critical ≥ 75, High ≥ 55, Moderate ≥ 35, otherwise Low.',
    'When an input is missing its weight is removed and remaining weights are re-normalised. If every factor is missing no score is issued.',
    'The top 60 clusters by score are returned; the total cluster count covers every India-bounding detection in the snapshot.',
    'GDACS significant wildfire events (GWIS-sourced) are listed separately and never alter FIRMS cluster scores.',
  ],
};

function statusFrom(provenance: FeedProvenance, hasData: boolean): FireDataStatus {
  if (!hasData) return 'OFFLINE';
  if (provenance.freshness === 'stale') return 'STALE';
  return provenance.delivery === 'live' ? 'LIVE' : 'CACHED';
}

function buildCluster(draft: FireClusterDraft): FireCluster {
  const [lat, lng] = draft.centroid;
  const nearest = nearestSettlement(lat, lng, FIRE_SETTLEMENTS);
  const risk = scoreFireRisk({
    maxFrp: draft.maxFrp > 0 ? draft.maxFrp : null,
    totalFrp: draft.totalFrp > 0 ? draft.totalFrp : null,
    hotspotCount: draft.hotspotCount,
    confidenceCounts: {
      high: draft.highConfidenceCount,
      nominal: draft.nominalConfidenceCount,
      low: draft.lowConfidenceCount,
    },
    nearestSettlementKm: nearest ? nearest.distanceKm : null,
    settlementPopulation: nearest ? nearest.population : null,
  });
  return { ...draft, nearestSettlement: nearest, risk };
}

function clusterOrder(a: FireCluster, b: FireCluster): number {
  const aScore = a.risk.score ?? -1;
  const bScore = b.risk.score ?? -1;
  if (aScore !== bScore) return bScore - aScore;
  return b.totalFrp - a.totalFrp || b.hotspotCount - a.hotspotCount;
}

function isIndiaFireEvent(record: GdacsEventRecord): boolean {
  if (record.affectedCountries.includes('IND') || record.country === 'India') return true;
  const [lng, lat] = record.coordinates;
  return inIndiaFireBbox(lat, lng);
}

function toEventSummary(record: GdacsEventRecord, status: FireDataStatus): FireEventSummary {
  const [lng, lat] = record.coordinates;
  const nearest = nearestSettlement(lat, lng, FIRE_SETTLEMENTS);
  return {
    id: `${record.eventid}-${record.episodeid}`,
    eventId: record.eventid,
    episodeId: record.episodeid,
    name: record.name,
    glide: record.glide,
    alertLevel: record.alertlevel,
    areaHectares: record.severityUnit && /ha/i.test(record.severityUnit) ? record.severityValue : null,
    country: record.country,
    fromDate: record.fromdate,
    toDate: record.todate,
    modifiedAt: record.datemodified,
    source: record.source,
    reportUrl: record.reportUrl,
    centroid: [lat, lng],
    nearestSettlement: nearest,
    status,
  };
}

function peakFrpFor(hotspots: FireHotspot[]): number | null {
  let peak: number | null = null;
  for (const hotspot of hotspots) {
    if (hotspot.frp !== null && (peak === null || hotspot.frp > peak)) peak = hotspot.frp;
  }
  return peak;
}

function buildFireSources(firmsProvenance?: FeedProvenance, gdacsProvenance?: FeedProvenance): FireSourceStatus[] {
  return [
    {
      name: 'NASA FIRMS',
      product: 'NOAA-20 VIIRS C2 active fire detections — South Asia 24h CSV snapshot',
      status: statusFrom(
        firmsProvenance ?? { provider: 'NASA FIRMS', product: '', sourceUrl: '', retrievedAt: null, dataTime: null, servedAt: new Date().toISOString(), freshness: 'unavailable', delivery: 'unavailable' },
        Boolean(firmsProvenance)
      ),
      url: 'https://firms.modaps.eosdis.nasa.gov/',
      note: 'Public CSV snapshot (no API key needed). Detections are satellite thermal anomalies, not confirmed wildfires.',
    },
    {
      name: 'GDACS Wildfires (GWIS)',
      product: 'Significant wildfire events (global, India-filtered)',
      status: statusFrom(
        gdacsProvenance ?? { provider: 'GDACS', product: '', sourceUrl: '', retrievedAt: null, dataTime: null, servedAt: new Date().toISOString(), freshness: 'unavailable', delivery: 'unavailable' },
        Boolean(gdacsProvenance)
      ),
      url: 'https://www.gdacs.org/',
      note: 'Only significant (Orange/Red) wildfire events appear; absence does not mean no fires are burning.',
    },
  ];
}

export async function getFireOverview(): Promise<FireOverviewResponse> {
  const [firmsResult, firesResult] = await Promise.all([fetchFirmsHotspotCsv(), fetchGdacsFires()]);

  const firmsStatus = statusFrom(firmsResult.provenance, Boolean(firmsResult.data));
  const allHotspots = firmsResult.data ? parseFirmsDetections(firmsResult.data) : [];
  const indiaHotspots = allHotspots.filter((hotspot) => inIndiaFireBbox(hotspot.lat, hotspot.lng));

  const drafts = clusterHotspots(indiaHotspots, FIRE_CLUSTER_CELL_DEG);
  const allClusters = drafts.map(buildCluster).sort(clusterOrder);
  const clusters = allClusters.slice(0, FIRE_TOP_CLUSTER_LIMIT);

  const gdacsStatus = statusFrom(firesResult.provenance, Boolean(firesResult.data));
  const events = (firesResult.data ?? [])
    .filter(isIndiaFireEvent)
    .sort((a, b) => Date.parse(b.fromdate) - Date.parse(a.fromdate))
    .map((record) => toEventSummary(record, gdacsStatus));

  const confidence = computeFireConfidence({
    firmsStatus,
    hotspotCount: indiaHotspots.length,
    clusterCount: allClusters.length,
    settlementsComplete: FIRE_SETTLEMENTS.every((settlement) => settlement.population > 0),
    gdacsStatus,
  });

  return {
    status: 'success',
    generatedAt: new Date().toISOString(),
    hotspots: {
      total: allHotspots.length,
      filtered: indiaHotspots.length,
      status: firmsStatus,
      dataTime: firmsResult.provenance.dataTime,
      highConfidence: indiaHotspots.filter((hotspot) => hotspot.confidence === 'high').length,
      nominalConfidence: indiaHotspots.filter((hotspot) => hotspot.confidence === 'nominal').length,
      nightDetections: indiaHotspots.filter((hotspot) => hotspot.daynight === 'N').length,
      peakFrp: peakFrpFor(indiaHotspots),
    },
    hotspotPoints: [...indiaHotspots]
      .sort((a, b) => (b.frp ?? -1) - (a.frp ?? -1))
      .slice(0, FIRE_HOTSPOT_POINT_LIMIT),
    clusters,
    clusterSummary: { total: allClusters.length, returned: clusters.length },
    temporal: temporalAnalysis(indiaHotspots),
    events,
    eventStatus: gdacsStatus,
    confidence,
    sources: buildFireSources(firmsResult.provenance, firesResult.provenance),
    methodology: FIRE_METHODOLOGY,
    disclaimer: FIRE_DISCLAIMER,
  };
}

export async function getFireSources(): Promise<FireSourceStatus[]> {
  const [firmsResult, firesResult] = await Promise.all([fetchFirmsHotspotCsv(), fetchGdacsFires()]);
  return buildFireSources(firmsResult.provenance, firesResult.provenance);
}
