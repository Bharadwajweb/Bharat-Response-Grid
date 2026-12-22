import type {
  FireClusterDraft,
  FireConfidenceLabel,
  FireDataStatus,
  FireDetectionConfidence,
  FireFactorKey,
  FireHotspot,
  FireNearestSettlement,
  FireRiskAssessment,
  FireRiskFactor,
  FireRiskLevel,
  FireSettlement,
  FireTemporalDay,
} from '../../types/fire';
import { haversineKm } from './cycloneEngine';

export const FIRE_RISK_WEIGHTS: Record<FireFactorKey, number> = {
  fireIntensity: 0.3,
  clusterSize: 0.15,
  detectionConfidence: 0.1,
  settlementProximity: 0.25,
  populationExposure: 0.2,
};

export const FIRE_RISK_THRESHOLDS = { critical: 75, high: 55, moderate: 35 };
export const FIRE_CLUSTER_CELL_DEG = 0.25;
export const FIRE_TOP_CLUSTER_LIMIT = 60;
export const FIRE_HOTSPOT_POINT_LIMIT = 2500;
export const INDIA_FIRE_BBOX = { latMin: 6, latMax: 38, lngMin: 68, lngMax: 98 };

const FACTOR_LABELS: Record<FireFactorKey, string> = {
  fireIntensity: 'Fire radiative power',
  clusterSize: 'Cluster detection count',
  detectionConfidence: 'Detection confidence',
  settlementProximity: 'Proximity to settlement',
  populationExposure: 'Settlement population exposure',
};

const CONFIDENCE_SCORE: Record<FireDetectionConfidence, number | null> = {
  high: 100,
  nominal: 60,
  low: 30,
  unknown: null,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function inIndiaFireBbox(lat: number, lng: number): boolean {
  return lat >= INDIA_FIRE_BBOX.latMin && lat <= INDIA_FIRE_BBOX.latMax && lng >= INDIA_FIRE_BBOX.lngMin && lng <= INDIA_FIRE_BBOX.lngMax;
}

function normaliseConfidence(value: string | undefined): FireDetectionConfidence {
  const text = (value ?? '').trim().toLowerCase();
  if (text === 'high' || text === 'h') return 'high';
  if (text === 'nominal' || text === 'n') return 'nominal';
  if (text === 'low' || text === 'l') return 'low';
  return 'unknown';
}

/** Parse FIRMS area-CSV rows (latitude, longitude, acq_date, acq_time, confidence, frp, daynight). */
export function parseFirmsDetections(rows: Record<string, string>[]): FireHotspot[] {
  const hotspots: FireHotspot[] = [];
  for (const row of rows) {
    const lat = Number(row.latitude);
    const lng = Number(row.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;
    const date = (row.acq_date ?? '').trim();
    const time = (row.acq_time ?? '').trim().padStart(4, '0');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}$/.test(time)) continue;
    const acquiredMs = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), Number(time.slice(0, 2)), Number(time.slice(2, 4)));
    if (!Number.isFinite(acquiredMs)) continue;
    const frpValue = Number(row.frp);
    const daynight = row.daynight === 'D' || row.daynight === 'N' ? row.daynight : 'U';
    hotspots.push({
      lat: round(lat, 3),
      lng: round(lng, 3),
      acquiredAt: new Date(acquiredMs).toISOString(),
      confidence: normaliseConfidence(row.confidence),
      frp: Number.isFinite(frpValue) && frpValue >= 0 ? round(frpValue, 2) : null,
      daynight,
      satellite: row.satellite ? row.satellite.trim().slice(0, 12) : null,
    });
  }
  return hotspots;
}

/**
 * Grid-based hotspot clustering: detections in the same 0.25° cell (~28 km) form one
 * cluster with an FRP-weighted centroid and summary statistics. Grid cells keep clusters
 * local (no chaining across long burning belts) and are fully deterministic.
 */
export function clusterHotspots(hotspots: FireHotspot[], cellDeg: number = FIRE_CLUSTER_CELL_DEG): FireClusterDraft[] {
  if (!hotspots.length) return [];
  const groups = new Map<string, FireHotspot[]>();
  for (const hotspot of hotspots) {
    const key = `${Math.floor(hotspot.lat / cellDeg)}:${Math.floor(hotspot.lng / cellDeg)}`;
    const list = groups.get(key) ?? [];
    list.push(hotspot);
    groups.set(key, list);
  }

  const drafts: FireClusterDraft[] = [];
  for (const members of groups.values()) {
    let weightSum = 0;
    let latSum = 0;
    let lngSum = 0;
    let totalFrp = 0;
    let maxFrp = 0;
    let highConfidenceCount = 0;
    let nominalConfidenceCount = 0;
    let lowConfidenceCount = 0;
    let nightCount = 0;
    let earliest = Infinity;
    let latest = -Infinity;
    for (const hotspot of members) {
      const weight = (hotspot.frp ?? 0) + 1;
      weightSum += weight;
      latSum += hotspot.lat * weight;
      lngSum += hotspot.lng * weight;
      if (hotspot.frp !== null) {
        totalFrp += hotspot.frp;
        maxFrp = Math.max(maxFrp, hotspot.frp);
      }
      if (hotspot.confidence === 'high') highConfidenceCount += 1;
      else if (hotspot.confidence === 'nominal') nominalConfidenceCount += 1;
      else if (hotspot.confidence === 'low') lowConfidenceCount += 1;
      if (hotspot.daynight === 'N') nightCount += 1;
      const acquired = Date.parse(hotspot.acquiredAt);
      earliest = Math.min(earliest, acquired);
      latest = Math.max(latest, acquired);
    }
    const centroidLat = latSum / weightSum;
    const centroidLng = lngSum / weightSum;
    const radiusKm = members.reduce((max, hotspot) => Math.max(max, haversineKm(centroidLat, centroidLng, hotspot.lat, hotspot.lng)), 0);
    drafts.push({
      id: '',
      centroid: [round(centroidLat, 4), round(centroidLng, 4)],
      hotspotCount: members.length,
      highConfidenceCount,
      nominalConfidenceCount,
      lowConfidenceCount,
      totalFrp: round(totalFrp, 1),
      maxFrp: round(maxFrp, 1),
      earliestAt: new Date(earliest).toISOString(),
      latestAt: new Date(latest).toISOString(),
      nightCount,
      radiusKm: round(radiusKm, 1),
    });
  }

  drafts.sort((a, b) => b.totalFrp - a.totalFrp || b.hotspotCount - a.hotspotCount || a.centroid[0] - b.centroid[0]);
  drafts.forEach((draft, index) => {
    draft.id = `fire-cluster-${index + 1}`;
  });
  return drafts;
}

export function nearestSettlement(lat: number, lng: number, settlements: FireSettlement[]): FireNearestSettlement | null {
  if (!settlements.length) return null;
  let best: FireNearestSettlement | null = null;
  for (const settlement of settlements) {
    const distanceKm = haversineKm(lat, lng, settlement.lat, settlement.lng);
    if (!best || distanceKm < best.distanceKm) {
      best = {
        id: settlement.id,
        name: settlement.name,
        state: settlement.state,
        distanceKm: round(distanceKm, 1),
        population: settlement.population,
      };
    }
  }
  return best;
}

export function fireRiskLevel(score: number): FireRiskLevel {
  if (score >= FIRE_RISK_THRESHOLDS.critical) return 'critical';
  if (score >= FIRE_RISK_THRESHOLDS.high) return 'high';
  if (score >= FIRE_RISK_THRESHOLDS.moderate) return 'moderate';
  return 'low';
}

export function fireRiskLabel(level: FireRiskLevel): string {
  switch (level) {
    case 'critical':
      return 'Critical';
    case 'high':
      return 'High';
    case 'moderate':
      return 'Moderate';
    case 'low':
      return 'Low';
    default:
      return 'Unknown';
  }
}

function buildFactor(key: FireFactorKey, rawScore: number | null, explanation: string): FireRiskFactor {
  const weight = FIRE_RISK_WEIGHTS[key];
  const missing = rawScore === null;
  return {
    key,
    label: FACTOR_LABELS[key],
    weight,
    rawScore: rawScore === null ? null : round(rawScore, 1),
    effectiveWeight: null,
    weightedScore: missing ? null : round(rawScore * weight, 1),
    explanation,
    missing,
  };
}

export interface FireRiskInput {
  maxFrp: number | null;
  totalFrp: number | null;
  hotspotCount: number | null;
  confidenceCounts: { high: number; nominal: number; low: number } | null;
  nearestSettlementKm: number | null;
  settlementPopulation: number | null;
}

export function scoreFireRisk(input: FireRiskInput): FireRiskAssessment {
  const factors: FireRiskFactor[] = [];

  if (input.maxFrp === null || input.maxFrp <= 0) {
    factors.push(buildFactor('fireIntensity', null, 'No fire radiative power value is reported for this cluster.'));
  } else {
    factors.push(
      buildFactor(
        'fireIntensity',
        clamp((input.maxFrp / 40) * 100, 0, 100),
        `Peak fire radiative power ${input.maxFrp} MW in the cluster (40 MW = 100).`
      )
    );
  }

  if (input.hotspotCount === null || input.hotspotCount <= 0) {
    factors.push(buildFactor('clusterSize', null, 'Detection count is unavailable.'));
  } else {
    factors.push(
      buildFactor(
        'clusterSize',
        clamp((input.hotspotCount / 25) * 100, 0, 100),
        `${input.hotspotCount} satellite detection${input.hotspotCount === 1 ? '' : 's'} in one ~0.25° grid cell (25 = 100).`
      )
    );
  }

  const counts = input.confidenceCounts;
  const known = counts ? counts.high + counts.nominal + counts.low : 0;
  if (!counts || known <= 0) {
    factors.push(buildFactor('detectionConfidence', null, 'Detection confidence values are unavailable.'));
  } else {
    const raw = (counts.high * 100 + counts.nominal * 60 + counts.low * 30) / known;
    factors.push(
      buildFactor(
        'detectionConfidence',
        clamp(raw, 0, 100),
        `Average VIIRS confidence ${Math.round(raw)}/100 across ${known} detections (high = 100, nominal = 60, low = 30).`
      )
    );
  }

  if (input.nearestSettlementKm === null) {
    factors.push(buildFactor('settlementProximity', null, 'No reference settlement is available to measure proximity.'));
  } else {
    factors.push(
      buildFactor(
        'settlementProximity',
        clamp(100 - input.nearestSettlementKm / 2, 0, 100),
        `Nearest reference settlement is ${Math.round(input.nearestSettlementKm)} km away (0 km = 100, 200 km = 0).`
      )
    );
  }

  if (input.settlementPopulation === null || input.settlementPopulation <= 0) {
    factors.push(buildFactor('populationExposure', null, 'Settlement population reference is unavailable.'));
  } else {
    factors.push(
      buildFactor(
        'populationExposure',
        clamp((100 * Math.log10(input.settlementPopulation / 100_000)) / Math.log10(200), 0, 100),
        `${input.settlementPopulation.toLocaleString('en-IN')} residents in the nearest settlement (Census 2011 planning reference); log scale, 1 lakh = 0 and 2 crore = 100.`
      )
    );
  }

  const available = factors.filter((factor) => !factor.missing && factor.rawScore !== null);
  const totalWeight = available.reduce((sum, factor) => sum + factor.weight, 0);
  const missingInputs = factors.filter((factor) => factor.missing).map((factor) => factor.label);

  if (totalWeight === 0) {
    return {
      score: null,
      level: 'unknown',
      label: fireRiskLabel('unknown'),
      factors,
      missingInputs,
      weightsNormalised: false,
      summary: 'No fire risk inputs are available for this cluster. Missing data is never treated as zero risk.',
    };
  }

  let weighted = 0;
  for (const factor of factors) {
    if (factor.missing || factor.rawScore === null) continue;
    const effectiveWeight = factor.weight / totalWeight;
    factor.effectiveWeight = round(effectiveWeight, 3);
    factor.weightedScore = round(factor.rawScore * effectiveWeight, 1);
    weighted += factor.rawScore * effectiveWeight;
  }

  const score = Math.round(clamp(weighted, 0, 100));
  const level = fireRiskLevel(score);
  const weightsNormalised = Math.abs(totalWeight - 1) > 0.001;
  const strongest = [...available].sort((a, b) => (b.weightedScore ?? 0) - (a.weightedScore ?? 0))[0];

  return {
    score,
    level,
    label: fireRiskLabel(level),
    factors,
    missingInputs,
    weightsNormalised,
    summary: `Weighted score ${score}/100 (${fireRiskLabel(level)}). Largest contribution: ${strongest.label.toLowerCase()}${
      weightsNormalised ? `; ${missingInputs.length} missing input${missingInputs.length === 1 ? '' : 's'} re-normalised the remaining weights` : ''
    }.`,
  };
}

export function temporalAnalysis(hotspots: FireHotspot[], maxDays: number = 7): FireTemporalDay[] {
  const byDay = new Map<string, FireTemporalDay>();
  for (const hotspot of hotspots) {
    const date = hotspot.acquiredAt.slice(0, 10);
    const day = byDay.get(date) ?? { date, detections: 0, highConfidence: 0, night: 0, totalFrp: 0 };
    day.detections += 1;
    if (hotspot.confidence === 'high') day.highConfidence += 1;
    if (hotspot.daynight === 'N') day.night += 1;
    day.totalFrp += hotspot.frp ?? 0;
    byDay.set(date, day);
  }
  return [...byDay.values()]
    .map((day) => ({ ...day, totalFrp: round(day.totalFrp, 1) }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-maxDays);
}

export interface FireConfidenceInput {
  firmsStatus: FireDataStatus;
  hotspotCount: number;
  clusterCount: number;
  settlementsComplete: boolean;
  gdacsStatus: FireDataStatus;
}

export function computeFireConfidence(input: FireConfidenceInput): { score: number; label: FireConfidenceLabel; notes: string[] } {
  let score = 20;
  const notes: string[] = [];

  if (input.firmsStatus === 'LIVE') {
    score += 25;
    notes.push('NASA FIRMS South Asia 24h CSV retrieved live.');
  } else if (input.firmsStatus === 'CACHED') {
    score += 15;
    notes.push('NASA FIRMS detections served from cache.');
  } else if (input.firmsStatus === 'STALE') {
    score += 8;
    notes.push('NASA FIRMS detections are stale.');
  } else {
    notes.push('NASA FIRMS detections are offline — no hotspots are shown.');
  }

  if (input.hotspotCount > 0) {
    score += 15;
    notes.push(`${input.hotspotCount} India-bounding detections parsed from the satellite snapshot.`);
  }
  if (input.clusterCount > 0) {
    score += 10;
    notes.push(`${input.clusterCount} spatial clusters derived from the detections.`);
  }
  if (input.settlementsComplete) {
    score += 10;
    notes.push('Reference settlement table complete.');
  }
  if (input.gdacsStatus === 'LIVE') {
    score += 10;
    notes.push('GDACS wildfire event list retrieved live.');
  } else if (input.gdacsStatus === 'CACHED') {
    score += 5;
    notes.push('GDACS wildfire event list served from cache.');
  } else {
    notes.push('GDACS wildfire event list unavailable.');
  }

  score = clamp(Math.round(score), 0, 100);
  const label: FireConfidenceLabel = score >= 75 ? 'High' : score >= 55 ? 'Moderate' : score >= 35 ? 'Low' : 'Very low';
  return { score, label, notes };
}

export const FIRE_DETECTION_CONFIDENCE_SCORES = CONFIDENCE_SCORE;
