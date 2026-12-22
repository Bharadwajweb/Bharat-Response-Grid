import type {
  CycloneConfidence,
  CycloneConfidenceLabel,
  CycloneDataStatus,
  CycloneFactorKey,
  CycloneGeometry,
  CycloneRiskAssessment,
  CycloneRiskFactor,
  CycloneRiskLevel,
  CycloneTrackPoint,
  CycloneWindSwath,
  LatLng,
} from '../../types/cyclone';
import { CYCLONE_COAST_HUBS } from '../../data/cycloneCoast';

export const CYCLONE_RISK_WEIGHTS: Record<CycloneFactorKey, number> = {
  windExposure: 0.35,
  trackProximity: 0.2,
  coastalVulnerability: 0.2,
  populationExposure: 0.15,
  eventSeverity: 0.1,
};

export const CYCLONE_RISK_THRESHOLDS = { critical: 75, high: 55, moderate: 35 };

const FACTOR_LABELS: Record<CycloneFactorKey, string> = {
  windExposure: 'Wind swath exposure',
  trackProximity: 'Distance from track / forecast cone',
  coastalVulnerability: 'Coastal vulnerability',
  populationExposure: 'Population exposure',
  eventSeverity: 'System severity',
};

const WIND_CLASS_THRESHOLDS: Record<string, number> = { Poly_Green: 60, Poly_Orange: 90, Poly_Red: 120 };
const INFLUENCE_RADIUS_KM = 600;
const EARTH_RADIUS_KM = 6371;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Ray-casting point-in-polygon test on a closed ring of [lat, lng] pairs. */
export function pointInRing(lat: number, lng: number, ring: LatLng[]): boolean {
  if (ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [latI, lngI] = ring[i];
    const [latJ, lngJ] = ring[j];
    const intersects = lngI > lng !== lngJ > lng && lat < ((latJ - latI) * (lng - lngI)) / (lngJ - lngI) + latI;
    if (intersects) inside = !inside;
  }
  return inside;
}

function projectToLocalKm(lat: number, lng: number, originLat: number, originLng: number): [number, number] {
  const x = toRadians(lng - originLng) * EARTH_RADIUS_KM * Math.cos(toRadians(originLat));
  const y = toRadians(lat - originLat) * EARTH_RADIUS_KM;
  return [x, y];
}

export function distanceToSegmentKm(point: LatLng, a: LatLng, b: LatLng): number {
  const [px, py] = projectToLocalKm(point[0], point[1], a[0], a[1]);
  const [bx, by] = projectToLocalKm(b[0], b[1], a[0], a[1]);
  const lengthSq = bx * bx + by * by;
  const t = lengthSq === 0 ? 0 : clamp((px * bx + py * by) / lengthSq, 0, 1);
  const dx = px - bx * t;
  const dy = py - by * t;
  return Math.sqrt(dx * dx + dy * dy);
}

export function distanceToRingKm(lat: number, lng: number, ring: LatLng[]): number | null {
  if (ring.length < 2) return null;
  if (pointInRing(lat, lng, ring)) return 0;
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    best = Math.min(best, distanceToSegmentKm([lat, lng], ring[i], ring[i + 1]));
  }
  return Number.isFinite(best) ? best : null;
}

export function nearestTrackPointKm(
  lat: number,
  lng: number,
  track: CycloneTrackPoint[]
): { distanceKm: number; point: CycloneTrackPoint } | null {
  let best: { distanceKm: number; point: CycloneTrackPoint } | null = null;
  for (const point of track) {
    const distanceKm = haversineKm(lat, lng, point.lat, point.lng);
    if (!best || distanceKm < best.distanceKm) best = { distanceKm, point };
  }
  return best;
}

export function nearestCoastDistanceKm(lat: number, lng: number): number | null {
  if (!CYCLONE_COAST_HUBS.length) return null;
  let best = Infinity;
  for (const hub of CYCLONE_COAST_HUBS) {
    best = Math.min(best, haversineKm(lat, lng, hub.lat, hub.lng));
  }
  return Number.isFinite(best) ? Math.round(best) : null;
}

interface RawGeometryFeature {
  properties?: Record<string, unknown>;
  geometry?: { type?: string; coordinates?: unknown };
}

function asLatLngRing(coordinates: unknown): LatLng[] {
  if (!Array.isArray(coordinates) || !Array.isArray(coordinates[0])) return [];
  const ring: LatLng[] = [];
  for (const pair of coordinates[0] as unknown[]) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const lng = Number(pair[0]);
    const lat = Number(pair[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) ring.push([lat, lng]);
  }
  return ring;
}

function parseTrackTime(label: string, referenceDate: string | null): string | null {
  const match = /^(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})\s+UTC$/i.exec(label.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const hour = Number(match[3]);
  const minute = Number(match[4]);
  const ref = referenceDate ? Date.parse(referenceDate) : NaN;
  const refDate = new Date(Number.isFinite(ref) ? ref : Date.now());
  let year = refDate.getUTCFullYear();
  if (Number.isFinite(ref) && month < refDate.getUTCMonth() + 1 - 6) year += 1;
  const time = Date.UTC(year, month - 1, day, hour, minute);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/**
 * Parse a GDACS `polygons/getgeometry` FeatureCollection into an observed track,
 * wind swaths (60 / 90 / 120 km/h) and the forecast uncertainty cone.
 */
export function parseGdacsGeometry(payload: unknown): CycloneGeometry {
  const collection = payload as { features?: RawGeometryFeature[] } | null;
  const features = Array.isArray(collection?.features) ? collection!.features : [];

  const trackByTime = new Map<string, CycloneTrackPoint>();
  const swathDrafts: { thresholdKmh: number; ring: LatLng[]; polygonDate: string | null }[] = [];
  let cone: LatLng[] | null = null;

  for (const feature of features) {
    const props = feature?.properties ?? {};
    const className = typeof props.Class === 'string' ? props.Class : '';
    const label = typeof props.polygonlabel === 'string' ? props.polygonlabel : '';
    const polygonDate = typeof props.polygondate === 'string' ? props.polygondate : null;

    if (className.startsWith('Point_Polygon_Point')) {
      const coordinates = (feature.geometry?.coordinates ?? null) as unknown;
      if (!Array.isArray(coordinates)) continue;
      let lat: number | null = null;
      let lng: number | null = null;
      if (typeof coordinates[0] === 'number' && coordinates.length >= 2) {
        lng = Number(coordinates[0]);
        lat = Number(coordinates[1]);
      } else {
        // GDACS track positions are buffered as small polygons: use the ring centroid.
        const ring = asLatLngRing(coordinates);
        if (ring.length >= 3) {
          const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
          const unique = closed ? ring.slice(0, -1) : ring;
          lat = unique.reduce((sum, point) => sum + point[0], 0) / unique.length;
          lng = unique.reduce((sum, point) => sum + point[1], 0) / unique.length;
        }
      }
      const time = parseTrackTime(label, polygonDate);
      if (time && lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && !trackByTime.has(time)) {
        trackByTime.set(time, { time, lat, lng });
      }
      continue;
    }

    if (className in WIND_CLASS_THRESHOLDS) {
      const ring = asLatLngRing(feature.geometry?.coordinates);
      if (ring.length >= 3) {
        swathDrafts.push({ thresholdKmh: WIND_CLASS_THRESHOLDS[className], ring, polygonDate });
      }
      continue;
    }

    if (className === 'Poly_Cones') {
      const ring = asLatLngRing(feature.geometry?.coordinates);
      if (ring.length >= 3) cone = ring;
    }
  }

  const track = [...trackByTime.values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const latestObservedAt = track.length ? track[track.length - 1].time : null;
  const latestObservedMs = latestObservedAt ? Date.parse(latestObservedAt) : NaN;

  const swaths: CycloneWindSwath[] = swathDrafts
    .map((draft) => {
      const parsedDate = draft.polygonDate ? Date.parse(draft.polygonDate) : NaN;
      const time = Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : null;
      const forecast = Number.isFinite(latestObservedMs) && Number.isFinite(parsedDate) ? parsedDate > latestObservedMs : false;
      return { thresholdKmh: draft.thresholdKmh, forecast, time, ring: draft.ring };
    })
    .sort((a, b) => Number(a.forecast) - Number(b.forecast) || a.thresholdKmh - b.thresholdKmh);

  return { track, swaths, cone, latestObservedAt };
}

export function strongestSwathAt(
  lat: number,
  lng: number,
  swaths: CycloneWindSwath[]
): CycloneWindSwath | null {
  let best: CycloneWindSwath | null = null;
  for (const swath of swaths) {
    if (!pointInRing(lat, lng, swath.ring)) continue;
    if (!best || swath.thresholdKmh > best.thresholdKmh || (swath.thresholdKmh === best.thresholdKmh && best.forecast && !swath.forecast)) {
      best = swath;
    }
  }
  return best;
}

export interface CycloneRiskInput {
  windExposureKmh: number | null;
  distanceToInfluenceKm: number | null;
  coastalVulnerability: number | null;
  districtPopulation: number | null;
  eventMaxWindKmh: number | null;
  alertScore: number | null;
}

export function cycloneRiskLevel(score: number): CycloneRiskLevel {
  if (score >= CYCLONE_RISK_THRESHOLDS.critical) return 'critical';
  if (score >= CYCLONE_RISK_THRESHOLDS.high) return 'high';
  if (score >= CYCLONE_RISK_THRESHOLDS.moderate) return 'moderate';
  return 'low';
}

export function riskLevelLabel(level: CycloneRiskLevel): string {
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

function buildFactor(
  key: CycloneFactorKey,
  rawScore: number | null,
  explanation: string
): CycloneRiskFactor {
  const weight = CYCLONE_RISK_WEIGHTS[key];
  const missing = rawScore === null;
  return {
    key,
    label: FACTOR_LABELS[key],
    weight,
    rawScore: rawScore === null ? null : Math.round(rawScore * 10) / 10,
    effectiveWeight: null,
    weightedScore: missing ? null : Math.round(rawScore * weight * 10) / 10,
    explanation,
    missing,
  };
}

export function scoreCycloneRisk(input: CycloneRiskInput): CycloneRiskAssessment {
  const factors: CycloneRiskFactor[] = [];

  if (input.windExposureKmh === null) {
    factors.push(buildFactor('windExposure', null, 'No GDACS wind swath covers this hub — wind exposure is not established from the feed.'));
  } else {
    factors.push(
      buildFactor(
        'windExposure',
        clamp(((input.windExposureKmh - 40) / 160) * 100, 0, 100),
        `Hub lies inside the GDACS ${input.windExposureKmh} km/h wind swath.`
      )
    );
  }

  if (input.distanceToInfluenceKm === null) {
    factors.push(buildFactor('trackProximity', null, 'No observed track point or forecast cone is available for this system.'));
  } else {
    factors.push(
      buildFactor(
        'trackProximity',
        clamp(100 - input.distanceToInfluenceKm / 4, 0, 100),
        `Nearest observed track point or forecast cone is ${Math.round(input.distanceToInfluenceKm)} km from the hub (0 km = 100, 400 km = 0).`
      )
    );
  }

  if (input.coastalVulnerability === null) {
    factors.push(buildFactor('coastalVulnerability', null, 'Coastal vulnerability metadata is unavailable.'));
  } else {
    factors.push(
      buildFactor(
        'coastalVulnerability',
        clamp(input.coastalVulnerability * 100, 0, 100),
        `Transparent coastal vulnerability heuristic = ${input.coastalVulnerability.toFixed(2)} (shore type, delta exposure, island isolation).`
      )
    );
  }

  if (input.districtPopulation === null || input.districtPopulation <= 0) {
    factors.push(buildFactor('populationExposure', null, 'District population reference is unavailable.'));
  } else {
    const raw = clamp((100 * Math.log10(input.districtPopulation / 100_000)) / Math.log10(200), 0, 100);
    factors.push(
      buildFactor(
        'populationExposure',
        raw,
        `${input.districtPopulation.toLocaleString('en-IN')} district residents (Census 2011 planning reference); log scale, 1 lakh = 0 and 2 crore = 100.`
      )
    );
  }

  if (input.eventMaxWindKmh === null && input.alertScore === null) {
    factors.push(buildFactor('eventSeverity', null, 'System intensity is not reported by the feed.'));
  } else if (input.eventMaxWindKmh !== null) {
    factors.push(
      buildFactor(
        'eventSeverity',
        clamp((input.eventMaxWindKmh / 220) * 100, 0, 100),
        `Maximum sustained wind reported for the system: ${Math.round(input.eventMaxWindKmh)} km/h (220 km/h = 100).`
      )
    );
  } else {
    factors.push(
      buildFactor(
        'eventSeverity',
        clamp(((input.alertScore ?? 0) / 3) * 100, 0, 100),
        `GDACS episode alert score ${input.alertScore} of 3 (used because wind speed is missing).`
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
      label: riskLevelLabel('unknown'),
      factors,
      missingInputs,
      weightsNormalised: false,
      summary: 'No cyclone exposure inputs are available for this hub. Missing data is never treated as zero risk.',
    };
  }

  let weighted = 0;
  for (const factor of factors) {
    if (factor.missing || factor.rawScore === null) continue;
    const effectiveWeight = factor.weight / totalWeight;
    factor.effectiveWeight = Math.round(effectiveWeight * 1000) / 1000;
    factor.weightedScore = Math.round(factor.rawScore * effectiveWeight * 10) / 10;
    weighted += factor.rawScore * effectiveWeight;
  }

  const score = Math.round(clamp(weighted, 0, 100));
  const level = cycloneRiskLevel(score);
  const weightsNormalised = Math.abs(totalWeight - 1) > 0.001;
  const strongest = [...available].sort((a, b) => (b.weightedScore ?? 0) - (a.weightedScore ?? 0))[0];

  return {
    score,
    level,
    label: riskLevelLabel(level),
    factors,
    missingInputs,
    weightsNormalised,
    summary: `Weighted score ${score}/100 (${riskLevelLabel(level)}). Largest contribution: ${strongest.label.toLowerCase()}${
      weightsNormalised ? `; ${missingInputs.length} missing input${missingInputs.length === 1 ? '' : 's'} re-normalised the remaining weights` : ''
    }.`,
  };
}

export function exposureFractionForHub(
  windExposureKmh: number | null,
  distanceToInfluenceKm: number | null,
  inScope: boolean
): number {
  if (!inScope) return 0;
  if (windExposureKmh !== null) {
    if (windExposureKmh >= 120) return 0.5;
    if (windExposureKmh >= 90) return 0.35;
    if (windExposureKmh >= 60) return 0.2;
  }
  if (distanceToInfluenceKm === null) return 0;
  return clamp(0.1 * (1 - distanceToInfluenceKm / INFLUENCE_RADIUS_KM), 0, 0.1);
}

export function estimateHubExposedPopulation(
  districtPopulation: number,
  windExposureKmh: number | null,
  distanceToInfluenceKm: number | null,
  inScope: boolean
): number {
  return Math.round(districtPopulation * exposureFractionForHub(windExposureKmh, distanceToInfluenceKm, inScope));
}

export function isHubInScope(distanceToInfluenceKm: number | null, inWindSwath: boolean): boolean {
  if (inWindSwath) return true;
  return distanceToInfluenceKm !== null && distanceToInfluenceKm <= INFLUENCE_RADIUS_KM;
}

export interface CycloneConfidenceInput {
  listStatus: CycloneDataStatus;
  geometryAvailable: boolean;
  trackPoints: number;
  hasWindSwath: boolean;
  hasCone: boolean;
  hubMetadataComplete: boolean;
  imdConfigured: boolean;
  incoisConfigured: boolean;
}

export function computeCycloneConfidence(input: CycloneConfidenceInput): CycloneConfidence {
  let score = 20;
  const notes: string[] = [];

  if (input.listStatus === 'LIVE') {
    score += 20;
    notes.push('GDACS event list retrieved live.');
  } else if (input.listStatus === 'CACHED') {
    score += 12;
    notes.push('GDACS event list served from cache.');
  } else if (input.listStatus === 'STALE') {
    score += 6;
    notes.push('GDACS event list is stale.');
  } else {
    notes.push('GDACS event list is offline.');
  }

  if (input.geometryAvailable) {
    score += 15;
    notes.push('GDACS geometry (track, wind swaths, cone) available.');
  } else {
    notes.push('GDACS geometry unavailable — hub exposure cannot be assessed.');
  }

  if (input.trackPoints >= 5) {
    score += 15;
    notes.push(`${input.trackPoints} observed track positions parsed.`);
  } else if (input.trackPoints >= 1) {
    score += 8;
    notes.push(`Only ${input.trackPoints} observed track position parsed.`);
  } else {
    notes.push('No observed track positions parsed.');
  }

  if (input.hasWindSwath) {
    score += 10;
    notes.push('Wind swath polygons parsed.');
  }
  if (input.hasCone) {
    score += 5;
    notes.push('Forecast uncertainty cone parsed.');
  }
  if (input.hubMetadataComplete) {
    score += 5;
    notes.push('Coastal hub metadata complete.');
  }
  if (input.imdConfigured) {
    score += 5;
    notes.push('IMD feed configured.');
  } else {
    notes.push('IMD cyclone warning feed not configured (offline).');
  }
  if (input.incoisConfigured) {
    score += 5;
    notes.push('INCOIS feed configured.');
  } else {
    notes.push('INCOIS storm-surge / ocean advisory feed not configured (offline).');
  }

  score = clamp(Math.round(score), 0, 100);
  const label: CycloneConfidenceLabel = score >= 75 ? 'High' : score >= 55 ? 'Moderate' : score >= 35 ? 'Low' : 'Very low';
  return { score, label, notes };
}

export function basinOf(lat: number, lng: number): 'Arabian Sea' | 'Bay of Bengal' | 'North Indian Ocean' | 'Other basin' {
  if (lat < -5 || lat > 35 || lng < 30 || lng > 110) return 'Other basin';
  if (lng < 77) return 'Arabian Sea';
  if (lng <= 100) return 'Bay of Bengal';
  return 'North Indian Ocean';
}
