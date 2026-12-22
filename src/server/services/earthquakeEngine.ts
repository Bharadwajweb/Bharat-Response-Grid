import type { EarthquakeEvent } from '../../types';
import type {
  EarthquakeConfidenceLabel,
  EarthquakeDailyPoint,
  EarthquakeDataStatus,
  EarthquakeDepthAnalysis,
  EarthquakeDepthClass,
  EarthquakeEnergyAnalysis,
  EarthquakeEventAssessment,
  EarthquakeExposedPlace,
  EarthquakeFactorKey,
  EarthquakeImpactAssessment,
  EarthquakeImpactFactor,
  EarthquakeImpactLevel,
  EarthquakeMagnitudeBin,
  EarthquakeNearestSettlement,
  EarthquakeRegionActivity,
  EarthquakeSettlement,
  SeismicZone,
} from '../../types/earthquake';
import { haversineKm } from './cycloneEngine';

export const EARTHQUAKE_IMPACT_WEIGHTS: Record<EarthquakeFactorKey, number> = {
  magnitude: 0.3,
  depth: 0.15,
  populationExposure: 0.35,
  seismicZone: 0.2,
};

export const EARTHQUAKE_IMPACT_THRESHOLDS = { critical: 75, high: 55, moderate: 35 };
export const EARTHQUAKE_INDIA_BBOX = { latMin: 6, latMax: 38, lngMin: 68, lngMax: 98 };
export const EARTHQUAKE_DEPTH_BOUNDS_KM = { shallowMax: 35, deepMin: 70 };
export const EARTHQUAKE_EXPOSURE_RADIUS_KM = 500;
export const EARTHQUAKE_TOP_EXPOSED_LIMIT = 12;
export const EARTHQUAKE_REGION_ATTRIBUTION_KM = 300;
export const EARTHQUAKE_HISTORY_DAYS = 30;
export const EARTHQUAKE_HISTORY_MIN_MAGNITUDE = 4.5;
export const EARTHQUAKE_HISTORY_EVENT_LIMIT = 300;
export const EARTHQUAKE_TOP_HISTORY_EVENTS = 10;

export const SEISMIC_ZONE_SCORES: Record<SeismicZone, number> = { 2: 25, 3: 50, 4: 75, 5: 100 };

export const EARTHQUAKE_MAGNITUDE_BINS: { label: string; min: number; max: number | null }[] = [
  { label: 'M4.5–4.9', min: 4.5, max: 5.0 },
  { label: 'M5.0–5.9', min: 5.0, max: 6.0 },
  { label: 'M6.0–6.9', min: 6.0, max: 7.0 },
  { label: 'M7.0+', min: 7.0, max: null },
];

const FACTOR_LABELS: Record<EarthquakeFactorKey, string> = {
  magnitude: 'Magnitude',
  depth: 'Focal depth',
  populationExposure: 'Population exposure',
  seismicZone: 'Seismic zone vulnerability',
};

const DEPTH_SCORES: Record<EarthquakeDepthClass, number> = { shallow: 100, intermediate: 60, deep: 25 };

const MMI_LABELS: { min: number; roman: string; label: string }[] = [
  { min: 10, roman: 'X+', label: 'Extreme' },
  { min: 9, roman: 'IX', label: 'Violent' },
  { min: 8, roman: 'VIII', label: 'Severe' },
  { min: 7, roman: 'VII', label: 'Very strong' },
  { min: 6, roman: 'VI', label: 'Strong' },
  { min: 5, roman: 'V', label: 'Moderate' },
  { min: 4, roman: 'IV', label: 'Light' },
  { min: 3, roman: 'III', label: 'Weak' },
  { min: 2, roman: 'II', label: 'Weak' },
  { min: 1, roman: 'I', label: 'Not felt' },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function inIndiaEarthquakeBbox(lat: number, lng: number): boolean {
  return lat >= EARTHQUAKE_INDIA_BBOX.latMin && lat <= EARTHQUAKE_INDIA_BBOX.latMax && lng >= EARTHQUAKE_INDIA_BBOX.lngMin && lng <= EARTHQUAKE_INDIA_BBOX.lngMax;
}

/**
 * Operational screening bands (shallow ≤ 35 km, intermediate 35–70 km, deep > 70 km).
 * Seismological conventions differ — shallow is often defined as 0–70 km.
 */
export function classifyDepth(depthKm: number): EarthquakeDepthAnalysis {
  const depth = Number.isFinite(depthKm) && depthKm > 0 ? depthKm : 0;
  if (depth <= EARTHQUAKE_DEPTH_BOUNDS_KM.shallowMax) {
    return {
      depthKm: depth,
      depthClass: 'shallow',
      label: 'Shallow',
      note: `Focal depth ${depth} km (≤ ${EARTHQUAKE_DEPTH_BOUNDS_KM.shallowMax} km): shallow events produce stronger surface shaking than deeper events of the same magnitude.`,
    };
  }
  if (depth <= EARTHQUAKE_DEPTH_BOUNDS_KM.deepMin) {
    return {
      depthKm: depth,
      depthClass: 'intermediate',
      label: 'Intermediate',
      note: `Focal depth ${depth} km (${EARTHQUAKE_DEPTH_BOUNDS_KM.shallowMax}–${EARTHQUAKE_DEPTH_BOUNDS_KM.deepMin} km): moderate depth attenuation of surface shaking.`,
    };
  }
  return {
    depthKm: depth,
    depthClass: 'deep',
    label: 'Deep',
    note: `Focal depth ${depth} km (> ${EARTHQUAKE_DEPTH_BOUNDS_KM.deepMin} km): deeper rupture attenuates shaking at the surface.`,
  };
}

/**
 * Gutenberg–Richter energy–magnitude relation: log10(E [J]) = 4.8 + 1.5 M.
 * TNT equivalent uses 4.184 × 10^9 J per ton of TNT.
 */
export function energyAnalysis(magnitude: number): EarthquakeEnergyAnalysis {
  const joulesLog10 = 4.8 + 1.5 * magnitude;
  const tntTons = 10 ** joulesLog10 / 4.184e9;
  return {
    magnitude,
    joulesLog10: round(joulesLog10, 2),
    tntTons: Number(tntTons.toPrecision(3)),
    note: 'Model estimate from the Gutenberg–Richter energy–magnitude relation, not a measurement of radiated seismic energy.',
  };
}

/**
 * Simplified attenuation screening model:
 *   MMI = 1.5·M − 1.8·log10(R) + 0.4
 * where R is hypocentral distance in km (epicentral distance² + depth², minimum 5 km), clamped to MMI 1–12.
 * It is a planning-grade heuristic, not a ShakeMap or a substitute for USGS PAGER / IMD intensity reports.
 */
export function estimateIntensity(magnitude: number, depthKm: number, epicentralDistanceKm: number): number {
  const hypocentralKm = Math.max(5, Math.hypot(Math.max(0, epicentralDistanceKm), Math.max(0, depthKm)));
  const mmi = 1.5 * magnitude - 1.8 * Math.log10(hypocentralKm) + 0.4;
  return round(clamp(mmi, 1, 12), 1);
}

/** Epicentral radius (km) where the estimated intensity drops to the given MMI threshold. */
export function shakingRadiusKm(magnitude: number, depthKm: number, mmiThreshold: number): number {
  const hypocentralKm = 10 ** ((1.5 * magnitude + 0.4 - mmiThreshold) / 1.8);
  const depth = Math.max(0, depthKm);
  if (!Number.isFinite(hypocentralKm) || hypocentralKm <= depth) return 0;
  return round(Math.sqrt(hypocentralKm ** 2 - depth ** 2), 1);
}

export function intensityLabel(intensity: number): string {
  const band = MMI_LABELS.find((item) => intensity >= item.min) ?? MMI_LABELS[MMI_LABELS.length - 1];
  return `${band.roman} – ${band.label}`;
}

export function shakingBand(intensity: number): EarthquakeExposedPlace['shakingBand'] {
  if (intensity >= 6) return 'strong';
  if (intensity >= 5) return 'moderate';
  if (intensity >= 3) return 'weak';
  return 'not-felt';
}

export interface EarthquakeExposureResult {
  nearestSettlement: EarthquakeNearestSettlement | null;
  exposedPlaces: EarthquakeExposedPlace[];
  settlementsInRange: number;
  exposedPopulation: number;
  strongShakingPopulation: number;
  maxIntensity: number | null;
  affectedZoneScore: number | null;
}

export function evaluateExposure(
  event: Pick<EarthquakeEvent, 'latitude' | 'longitude' | 'magnitude' | 'depthKm'>,
  settlements: EarthquakeSettlement[],
  radiusKm: number = EARTHQUAKE_EXPOSURE_RADIUS_KM
): EarthquakeExposureResult {
  let nearestSettlement: EarthquakeNearestSettlement | null = null;
  const places: EarthquakeExposedPlace[] = [];
  let settlementsInRange = 0;
  let exposedPopulation = 0;
  let strongShakingPopulation = 0;
  let maxIntensity: number | null = null;
  let zoneWeight = 0;
  let zoneWeightedScore = 0;

  for (const settlement of settlements) {
    const distanceKm = haversineKm(event.latitude, event.longitude, settlement.lat, settlement.lng);
    if (!nearestSettlement || distanceKm < nearestSettlement.distanceKm) {
      nearestSettlement = {
        id: settlement.id,
        name: settlement.name,
        state: settlement.state,
        distanceKm: round(distanceKm, 1),
        population: settlement.population,
        seismicZone: settlement.seismicZone,
      };
    }
    if (distanceKm > radiusKm) continue;
    settlementsInRange += 1;
    const intensity = estimateIntensity(event.magnitude, event.depthKm, distanceKm);
    maxIntensity = maxIntensity === null ? intensity : Math.max(maxIntensity, intensity);
    if (intensity >= 3) {
      places.push({
        id: settlement.id,
        name: settlement.name,
        state: settlement.state,
        distanceKm: round(distanceKm, 1),
        population: settlement.population,
        seismicZone: settlement.seismicZone,
        intensity,
        intensityLabel: intensityLabel(intensity),
        shakingBand: shakingBand(intensity),
      });
    }
    if (intensity >= 5) {
      exposedPopulation += settlement.population;
      zoneWeight += settlement.population;
      zoneWeightedScore += settlement.population * SEISMIC_ZONE_SCORES[settlement.seismicZone];
      if (intensity >= 6) strongShakingPopulation += settlement.population;
    }
  }

  places.sort((a, b) => b.intensity - a.intensity || b.population - a.population || a.distanceKm - b.distanceKm);

  return {
    nearestSettlement,
    exposedPlaces: places.slice(0, EARTHQUAKE_TOP_EXPOSED_LIMIT),
    settlementsInRange,
    exposedPopulation,
    strongShakingPopulation,
    maxIntensity,
    affectedZoneScore: zoneWeight > 0 ? round(zoneWeightedScore / zoneWeight, 1) : null,
  };
}

export function earthquakeImpactLevel(score: number): EarthquakeImpactLevel {
  if (score >= EARTHQUAKE_IMPACT_THRESHOLDS.critical) return 'critical';
  if (score >= EARTHQUAKE_IMPACT_THRESHOLDS.high) return 'high';
  if (score >= EARTHQUAKE_IMPACT_THRESHOLDS.moderate) return 'moderate';
  return 'low';
}

export function earthquakeImpactLabel(level: EarthquakeImpactLevel): string {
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
      return 'Not assessed';
  }
}

function buildFactor(key: EarthquakeFactorKey, rawScore: number | null, explanation: string): EarthquakeImpactFactor {
  const weight = EARTHQUAKE_IMPACT_WEIGHTS[key];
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

export interface EarthquakeImpactInput {
  magnitude: number | null;
  depthKm: number | null;
  /** Reference-city population modelled at MMI V+; null when no reference settlement is inside the screening radius. */
  exposedPopulation: number | null;
  settlementsInRange: number;
  /** Population-weighted IS 1893 seismic zone score of exposed reference cities (25–100). */
  zoneScore: number | null;
}

export function assessEarthquakeImpact(input: EarthquakeImpactInput): EarthquakeImpactAssessment {
  const factors: EarthquakeImpactFactor[] = [];

  if (input.magnitude === null || !Number.isFinite(input.magnitude) || input.magnitude <= 0) {
    factors.push(buildFactor('magnitude', null, 'No magnitude value is reported for this event.'));
  } else {
    factors.push(
      buildFactor(
        'magnitude',
        clamp(((input.magnitude - 2.5) / 5) * 100, 0, 100),
        `Magnitude ${input.magnitude} on the USGS magnitude scale (M2.5 = 0, M7.5+ = 100).`
      )
    );
  }

  if (input.depthKm === null || !Number.isFinite(input.depthKm) || input.depthKm < 0) {
    factors.push(buildFactor('depth', null, 'Focal depth is unavailable.'));
  } else {
    const depth = classifyDepth(input.depthKm);
    factors.push(
      buildFactor(
        'depth',
        DEPTH_SCORES[depth.depthClass],
        `Focal depth ${Math.round(depth.depthKm)} km — ${depth.label.toLowerCase()} band (shallow ≤ ${EARTHQUAKE_DEPTH_BOUNDS_KM.shallowMax} km = 100, intermediate = 60, deep > ${EARTHQUAKE_DEPTH_BOUNDS_KM.deepMin} km = 25).`
      )
    );
  }

  if (input.exposedPopulation === null || input.settlementsInRange <= 0) {
    factors.push(buildFactor('populationExposure', null, 'No reference settlement lies inside the 500 km exposure screening radius.'));
  } else if (input.exposedPopulation <= 0) {
    factors.push(
      buildFactor('populationExposure', 0, 'No reference settlement is modelled at MMI V or above, so screened population exposure is zero.')
    );
  } else {
    factors.push(
      buildFactor(
        'populationExposure',
        clamp(Math.log10(input.exposedPopulation / 10_000) * 25, 0, 100),
        `${input.exposedPopulation.toLocaleString('en-IN')} reference-city residents modelled at MMI V or above (Census 2011 planning reference; log scale, 10,000 = 0 and 10 crore = 100).`
      )
    );
  }

  if (input.zoneScore === null) {
    factors.push(buildFactor('seismicZone', null, 'No exposed reference city is available to weight seismic zone vulnerability.'));
  } else {
    factors.push(
      buildFactor(
        'seismicZone',
        clamp(input.zoneScore, 0, 100),
        `Population-weighted BIS IS 1893 seismic zone of exposed reference cities (Zone II = 25, Zone III = 50, Zone IV = 75, Zone V = 100).`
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
      label: earthquakeImpactLabel('unknown'),
      factors,
      missingInputs,
      weightsNormalised: false,
      summary: 'No impact inputs are available for this event. Missing data is never treated as zero impact.',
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
  const level = earthquakeImpactLevel(score);
  const weightsNormalised = Math.abs(totalWeight - 1) > 0.001;
  const strongest = [...available].sort((a, b) => (b.weightedScore ?? 0) - (a.weightedScore ?? 0))[0];

  return {
    score,
    level,
    label: earthquakeImpactLabel(level),
    factors,
    missingInputs,
    weightsNormalised,
    summary: `Weighted score ${score}/100 (${earthquakeImpactLabel(level)}). Largest contribution: ${strongest.label.toLowerCase()}${
      weightsNormalised ? `; ${missingInputs.length} missing input${missingInputs.length === 1 ? '' : 's'} re-normalised the remaining weights` : ''
    }.`,
  };
}

export function assessEarthquakeEvent(
  event: EarthquakeEvent,
  settlements: EarthquakeSettlement[],
  window: 'daily' | 'history'
): EarthquakeEventAssessment {
  const exposure = evaluateExposure(event, settlements);
  return {
    ...event,
    window,
    inIndiaRegion: inIndiaEarthquakeBbox(event.latitude, event.longitude),
    depth: classifyDepth(event.depthKm),
    energy: energyAnalysis(event.magnitude),
    nearestSettlement: exposure.nearestSettlement,
    exposedPlaces: exposure.exposedPlaces,
    exposedPopulation: exposure.exposedPopulation,
    strongShakingPopulation: exposure.strongShakingPopulation,
    maxIntensity: exposure.maxIntensity,
    strongShakingRadiusKm: shakingRadiusKm(event.magnitude, event.depthKm, 6),
    moderateShakingRadiusKm: shakingRadiusKm(event.magnitude, event.depthKm, 5),
    impact: assessEarthquakeImpact({
      magnitude: event.magnitude,
      depthKm: event.depthKm,
      exposedPopulation: exposure.settlementsInRange === 0 ? null : exposure.exposedPopulation,
      settlementsInRange: exposure.settlementsInRange,
      zoneScore: exposure.affectedZoneScore,
    }),
  };
}

export function magnitudeBins(events: { magnitude: number }[]): EarthquakeMagnitudeBin[] {
  return EARTHQUAKE_MAGNITUDE_BINS.map((bin) => ({
    ...bin,
    count: events.filter((event) => event.magnitude >= bin.min && (bin.max === null || event.magnitude < bin.max)).length,
  }));
}

export function depthCounts(events: { depthKm: number }[]): Record<EarthquakeDepthClass, number> {
  const counts: Record<EarthquakeDepthClass, number> = { shallow: 0, intermediate: 0, deep: 0 };
  for (const event of events) counts[classifyDepth(event.depthKm).depthClass] += 1;
  return counts;
}

export function summarizeDepths(events: { depthKm: number }[]): { meanDepthKm: number | null; medianDepthKm: number | null } {
  if (!events.length) return { meanDepthKm: null, medianDepthKm: null };
  const depths = events.map((event) => (Number.isFinite(event.depthKm) ? event.depthKm : 0)).sort((a, b) => a - b);
  const mean = depths.reduce((sum, depth) => sum + depth, 0) / depths.length;
  const middle = Math.floor(depths.length / 2);
  const median = depths.length % 2 === 1 ? depths[middle] : (depths[middle - 1] + depths[middle]) / 2;
  return { meanDepthKm: round(mean, 1), medianDepthKm: round(median, 1) };
}

/** Zero-filled UTC daily counts for the trailing `days` days ending at `nowMs`. */
export function dailyActivity(events: { time: number; magnitude: number }[], days: number, nowMs: number): EarthquakeDailyPoint[] {
  const byDate = new Map<string, EarthquakeDailyPoint>();
  const today = new Date(nowMs);
  const endUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const startUtc = endUtc - (days - 1) * 86_400_000;
  for (let ms = startUtc; ms <= endUtc; ms += 86_400_000) {
    const date = new Date(ms).toISOString().slice(0, 10);
    byDate.set(date, { date, count: 0, maxMagnitude: null });
  }
  for (const event of events) {
    if (!Number.isFinite(event.time)) continue;
    const date = new Date(event.time).toISOString().slice(0, 10);
    const point = byDate.get(date);
    if (!point) continue;
    point.count += 1;
    point.maxMagnitude = point.maxMagnitude === null ? event.magnitude : Math.max(point.maxMagnitude, event.magnitude);
  }
  return [...byDate.values()];
}

/** Attribute events to the nearest reference city within `maxDistanceKm` and rank by event count. */
export function regionActivity(
  events: Pick<EarthquakeEvent, 'latitude' | 'longitude'>[],
  settlements: EarthquakeSettlement[],
  maxDistanceKm: number = EARTHQUAKE_REGION_ATTRIBUTION_KM,
  limit: number = 8
): EarthquakeRegionActivity[] {
  const counts = new Map<string, EarthquakeRegionActivity>();
  for (const event of events) {
    let nearest: { name: string; state: string; distanceKm: number } | null = null;
    for (const settlement of settlements) {
      const distanceKm = haversineKm(event.latitude, event.longitude, settlement.lat, settlement.lng);
      if (!nearest || distanceKm < nearest.distanceKm) nearest = { name: settlement.name, state: settlement.state, distanceKm };
    }
    if (!nearest || nearest.distanceKm > maxDistanceKm) continue;
    const key = `${nearest.name}|${nearest.state}`;
    const entry = counts.get(key) ?? { name: nearest.name, state: nearest.state, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}

export interface EarthquakeConfidenceInput {
  feedStatus: EarthquakeDataStatus;
  historyStatus: EarthquakeDataStatus;
  inRegionCount: number;
  historyTotal: number;
  settlementsComplete: boolean;
}

export function computeEarthquakeConfidence(input: EarthquakeConfidenceInput): {
  score: number;
  label: EarthquakeConfidenceLabel;
  notes: string[];
} {
  let score = 15;
  const notes: string[] = [];

  if (input.feedStatus === 'LIVE') {
    score += 25;
    notes.push('USGS M2.5+ past-day feed retrieved live.');
  } else if (input.feedStatus === 'CACHED') {
    score += 15;
    notes.push('USGS past-day feed served from cache.');
  } else if (input.feedStatus === 'STALE') {
    score += 8;
    notes.push('USGS past-day feed is stale — cached events may be out of date.');
  } else {
    notes.push('USGS past-day feed is offline — no recent events are shown.');
  }

  if (input.historyStatus === 'LIVE') {
    score += 20;
    notes.push(`USGS 30-day M${EARTHQUAKE_HISTORY_MIN_MAGNITUDE}+ regional catalog retrieved live.`);
  } else if (input.historyStatus === 'CACHED') {
    score += 12;
    notes.push('USGS 30-day regional catalog served from cache.');
  } else if (input.historyStatus === 'STALE') {
    score += 6;
    notes.push('USGS 30-day regional catalog is stale.');
  } else {
    notes.push('USGS 30-day regional catalog is offline — history analytics are empty.');
  }

  if (input.inRegionCount > 0) {
    score += 10;
    notes.push(`${input.inRegionCount} M2.5+ event${input.inRegionCount === 1 ? '' : 's'} inside the India-region box in the past day.`);
  } else if (input.feedStatus !== 'OFFLINE') {
    notes.push('No M2.5+ event was reported inside the India-region box in the past day.');
  }
  if (input.historyTotal > 0) {
    score += 15;
    notes.push(`${input.historyTotal} M${EARTHQUAKE_HISTORY_MIN_MAGNITUDE}+ event${input.historyTotal === 1 ? '' : 's'} in the 30-day regional catalog.`);
  }
  if (input.settlementsComplete) {
    score += 15;
    notes.push('Reference city table complete with population and BIS seismic zone for all cities.');
  } else {
    notes.push('Reference city table is incomplete — exposure screening is partial.');
  }

  score = clamp(Math.round(score), 0, 100);
  const label: EarthquakeConfidenceLabel = score >= 75 ? 'High' : score >= 55 ? 'Moderate' : score >= 35 ? 'Low' : 'Very low';
  return { score, label, notes };
}
