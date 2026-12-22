// ─── BRG Cyclone Intelligence Types ───
export type CycloneDataStatus = 'LIVE' | 'CACHED' | 'STALE' | 'OFFLINE';
export type CycloneRiskLevel = 'critical' | 'high' | 'moderate' | 'low' | 'unknown';
export type CycloneConfidenceLabel = 'High' | 'Moderate' | 'Low' | 'Very low';
export type CycloneBasin = 'Arabian Sea' | 'Bay of Bengal' | 'North Indian Ocean' | 'Other basin';

export type LatLng = [number, number];

export interface CycloneTrackPoint {
  time: string;
  lat: number;
  lng: number;
}

export interface CycloneWindSwath {
  thresholdKmh: number;
  forecast: boolean;
  time: string | null;
  /** Closed ring as [lat, lng] pairs. */
  ring: LatLng[];
}

export interface CycloneGeometry {
  track: CycloneTrackPoint[];
  swaths: CycloneWindSwath[];
  /** Forecast uncertainty cone as a closed ring of [lat, lng] pairs. */
  cone: LatLng[] | null;
  latestObservedAt: string | null;
}

export interface CycloneEventSummary {
  id: string;
  eventId: number;
  episodeId: number;
  name: string;
  glide: string | null;
  alertLevel: string;
  alertScore: number | null;
  maxWindKmh: number | null;
  basin: CycloneBasin;
  country: string | null;
  affectedCountries: string[];
  fromDate: string;
  toDate: string;
  modifiedAt: string | null;
  isCurrent: boolean;
  source: string;
  reportUrl: string;
  /** [lat, lng] centroid reported by GDACS. */
  centroid: LatLng;
  distanceToCoastKm: number | null;
  status: CycloneDataStatus;
  dataTime: string | null;
  hasGeometry: boolean;
  geometryStatus: CycloneDataStatus;
  trackedPoints: number;
  peakHubRiskScore: number | null;
  affectedHubs: number;
  exposedPopulation: number;
}

export interface CycloneHubMeta {
  district: string;
  /** Census 2011 district population — planning reference. */
  districtPopulation: number;
  /** Deltaic or low-lying shoreline where storm surge and wind penetration are typically higher. */
  lowLying: boolean;
  note?: string;
}

export interface CycloneCoastHub {
  id: string;
  name: string;
  stateOrUT: string;
  kind: 'Port' | 'Coastal city' | 'Island hub';
  lat: number;
  lng: number;
  district: string;
  districtPopulation: number;
  lowLying: boolean;
  /** 0–1 transparent planning heuristic, not a surveyed vulnerability index. */
  coastalVulnerability: number;
  vulnerabilityNote: string;
}

export type CycloneFactorKey = 'windExposure' | 'trackProximity' | 'coastalVulnerability' | 'populationExposure' | 'eventSeverity';

export interface CycloneRiskFactor {
  key: CycloneFactorKey;
  label: string;
  weight: number;
  rawScore: number | null;
  effectiveWeight: number | null;
  weightedScore: number | null;
  explanation: string;
  missing: boolean;
}

export interface CycloneRiskAssessment {
  score: number | null;
  level: CycloneRiskLevel;
  label: string;
  factors: CycloneRiskFactor[];
  missingInputs: string[];
  weightsNormalised: boolean;
  summary: string;
}

export interface CycloneHubAssessment {
  hub: CycloneCoastHub;
  inScope: boolean;
  distanceToTrackKm: number | null;
  distanceToConeKm: number | null;
  nearestTrackTime: string | null;
  windExposureKmh: number | null;
  windSwathForecast: boolean;
  risk: CycloneRiskAssessment;
  exposedPopulation: number;
}

export interface CycloneFeedProvenance {
  provider: string;
  product: string;
  sourceUrl: string;
  retrievedAt: string | null;
  dataTime: string | null;
  freshness: 'fresh' | 'stale' | 'unknown' | 'unavailable';
  delivery: 'live' | 'cache' | 'unavailable';
  note?: string;
}

export interface CycloneConfidence {
  score: number;
  label: CycloneConfidenceLabel;
  notes: string[];
}

export interface CycloneEventDetail {
  event: CycloneEventSummary;
  track: CycloneTrackPoint[];
  swaths: CycloneWindSwath[];
  cone: LatLng[] | null;
  assessments: CycloneHubAssessment[];
  confidence: CycloneConfidence;
  provenance: { list: CycloneFeedProvenance; geometry: CycloneFeedProvenance };
}

export interface CycloneSourceStatus {
  name: string;
  product: string;
  status: CycloneDataStatus;
  url: string;
  note: string;
}

export interface CycloneMethodology {
  weights: Record<CycloneFactorKey, number>;
  riskThresholds: { critical: number; high: number; moderate: number };
  notes: string[];
}

export interface CycloneOverviewResponse {
  status: 'success';
  generatedAt: string;
  events: CycloneEventSummary[];
  focusEventId: string | null;
  focusEvent: CycloneEventDetail | null;
  sources: CycloneSourceStatus[];
  methodology: CycloneMethodology;
  disclaimer: string;
}
