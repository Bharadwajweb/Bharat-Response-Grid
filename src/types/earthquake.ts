// ─── BRG Earthquake Intelligence Types ───
import type { EarthquakeEvent } from './index';

export type EarthquakeDataStatus = 'LIVE' | 'CACHED' | 'STALE' | 'OFFLINE';
export type EarthquakeDepthClass = 'shallow' | 'intermediate' | 'deep';
export type EarthquakeImpactLevel = 'critical' | 'high' | 'moderate' | 'low' | 'unknown';
export type EarthquakeConfidenceLabel = 'High' | 'Moderate' | 'Low' | 'Very low';
/** Approximate BIS IS 1893 (Part 1):2016 seismic zone (II = 2 … V = 5). */
export type SeismicZone = 2 | 3 | 4 | 5;

export interface EarthquakeSettlement {
  id: string;
  name: string;
  state: string;
  lat: number;
  lng: number;
  /** Approximate Census 2011 urban agglomeration / city population — planning reference. */
  population: number;
  seismicZone: SeismicZone;
}

export interface EarthquakeDepthAnalysis {
  depthKm: number;
  depthClass: EarthquakeDepthClass;
  label: string;
  note: string;
}

export interface EarthquakeEnergyAnalysis {
  magnitude: number;
  joulesLog10: number;
  tntTons: number;
  note: string;
}

export type EarthquakeShakingBand = 'strong' | 'moderate' | 'weak' | 'not-felt';

export interface EarthquakeExposedPlace {
  id: string;
  name: string;
  state: string;
  distanceKm: number;
  population: number;
  seismicZone: SeismicZone;
  /** Estimated Modified Mercalli Intensity at the city (1–12). */
  intensity: number;
  intensityLabel: string;
  shakingBand: EarthquakeShakingBand;
}

export interface EarthquakeNearestSettlement {
  id: string;
  name: string;
  state: string;
  distanceKm: number;
  population: number;
  seismicZone: SeismicZone;
}

export type EarthquakeFactorKey = 'magnitude' | 'depth' | 'populationExposure' | 'seismicZone';

export interface EarthquakeImpactFactor {
  key: EarthquakeFactorKey;
  label: string;
  weight: number;
  rawScore: number | null;
  effectiveWeight: number | null;
  weightedScore: number | null;
  explanation: string;
  missing: boolean;
}

export interface EarthquakeImpactAssessment {
  score: number | null;
  level: EarthquakeImpactLevel;
  label: string;
  factors: EarthquakeImpactFactor[];
  missingInputs: string[];
  weightsNormalised: boolean;
  summary: string;
}

export interface EarthquakeEventAssessment extends EarthquakeEvent {
  window: 'daily' | 'history';
  inIndiaRegion: boolean;
  depth: EarthquakeDepthAnalysis;
  energy: EarthquakeEnergyAnalysis;
  nearestSettlement: EarthquakeNearestSettlement | null;
  exposedPlaces: EarthquakeExposedPlace[];
  /** Reference-city population modelled at MMI V or above (within the screening radius). */
  exposedPopulation: number;
  /** Reference-city population modelled at MMI VI or above. */
  strongShakingPopulation: number;
  maxIntensity: number | null;
  strongShakingRadiusKm: number;
  moderateShakingRadiusKm: number;
  impact: EarthquakeImpactAssessment;
}

export interface EarthquakeMagnitudeBin {
  label: string;
  min: number;
  max: number | null;
  count: number;
}

export interface EarthquakeDailyPoint {
  date: string;
  count: number;
  maxMagnitude: number | null;
}

export interface EarthquakeRegionActivity {
  name: string;
  state: string;
  count: number;
}

export interface EarthquakeHistoryAnalytics {
  status: EarthquakeDataStatus;
  dataTime: string | null;
  windowDays: number;
  minimumMagnitude: number;
  eventLimit: number;
  total: number;
  largest: EarthquakeEventAssessment | null;
  meanDepthKm: number | null;
  medianDepthKm: number | null;
  depthCounts: Record<EarthquakeDepthClass, number>;
  magnitudeBins: EarthquakeMagnitudeBin[];
  daily: EarthquakeDailyPoint[];
  dailyAverage: number;
  todayCount: number;
  activityRatio: number | null;
  regionActivity: EarthquakeRegionActivity[];
  topEvents: EarthquakeEventAssessment[];
}

export interface EarthquakeSourceStatus {
  name: string;
  product: string;
  status: EarthquakeDataStatus;
  url: string;
  note: string;
}

export interface EarthquakeMethodology {
  weights: Record<EarthquakeFactorKey, number>;
  impactThresholds: { critical: number; high: number; moderate: number };
  model: {
    intensity: string;
    energy: string;
  };
  historyWindowDays: number;
  historyMinimumMagnitude: number;
  exposureRadiusKm: number;
  topExposedLimit: number;
  notes: string[];
}

export interface EarthquakeOverviewResponse {
  status: 'success';
  generatedAt: string;
  feed: {
    status: EarthquakeDataStatus;
    dataTime: string | null;
    retrievedAt: string | null;
    totalGlobal: number;
    inRegion: number;
    maxMagnitude: number | null;
  };
  events: EarthquakeEventAssessment[];
  history: EarthquakeHistoryAnalytics;
  confidence: { score: number; label: EarthquakeConfidenceLabel; notes: string[] };
  sources: EarthquakeSourceStatus[];
  methodology: EarthquakeMethodology;
  disclaimer: string;
}
