// ─── BRG Flood Intelligence Types ───
export type FloodDataStatus = 'LIVE' | 'CACHED' | 'STALE' | 'OFFLINE';
export type FloodRiskLevel = 'critical' | 'high' | 'moderate' | 'low' | 'unknown';
export type FloodConfidenceLabel = 'High' | 'Moderate' | 'Low' | 'Very low';
export type FloodElevationSource = 'open-meteo' | 'reference' | 'unavailable';

export interface FloodHistoricalEvent {
  year: number;
  label: string;
  rainfall24hMm?: number;
  fatalities?: number;
  affected?: number;
  source: string;
}

export interface FloodStation {
  id: string;
  corridor: string;
  name: string;
  river: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
  referenceElevationM: number;
  /** Census 2011 district population — planning reference. */
  districtPopulation: number;
  /** Share of district population living in the flood-prone zone — planning estimate. */
  floodplainShare: number;
  floodProneAreaSqKm: number;
  /** 0–1 planning heuristic: 0 = no drainage capacity, 1 = fully drained. */
  drainageCapacity: number;
  terrainNote: string;
  historicalEvents: FloodHistoricalEvent[];
}

export interface FloodRainfallPoint {
  time: string;
  mm: number;
  forecast: boolean;
}

export interface FloodRainfallDailyTotal {
  date: string;
  totalMm: number;
  forecast: boolean;
}

export interface FloodRainfallAnalysis {
  status: FloodDataStatus;
  last24hMm: number;
  last72hMm: number;
  last7dMm: number;
  forecast24hMm: number;
  peakHourlyMm: number;
  wetHours: number;
  imdCategory: string;
  daily: FloodRainfallDailyTotal[];
  hourly: FloodRainfallPoint[];
  dataTime: string | null;
}

export interface FloodDischargePoint {
  date: string;
  dischargeM3s: number | null;
  forecast: boolean;
}

export interface FloodDischargeAnalysis {
  status: FloodDataStatus;
  currentM3s: number | null;
  mean7dM3s: number | null;
  max7dM3s: number | null;
  anomalyRatio: number | null;
  trend: 'rising' | 'falling' | 'steady' | 'unknown';
  forecastPeakM3s: number | null;
  forecastPeakTime: string | null;
  forecastPeakRatio: number | null;
  series: FloodDischargePoint[];
  dataTime: string | null;
}

export type FloodFactorKey = 'rainfall' | 'riverDischarge' | 'terrain' | 'population' | 'drainage';

export interface FloodRiskFactor {
  key: FloodFactorKey;
  label: string;
  weight: number;
  rawScore: number | null;
  effectiveWeight: number | null;
  weightedScore: number | null;
  explanation: string;
  missing: boolean;
}

export interface FloodRiskAssessment {
  score: number | null;
  level: FloodRiskLevel;
  label: string;
  factors: FloodRiskFactor[];
  missingInputs: string[];
  weightsNormalised: boolean;
  summary: string;
}

export interface FloodRiskInput {
  rainfall: {
    last24hMm: number;
    last72hMm: number;
    forecast24hMm: number;
    imdCategory: string;
  } | null;
  discharge: {
    currentM3s?: number | null;
    mean7dM3s?: number | null;
    anomalyRatio: number | null;
    forecastPeakM3s?: number | null;
    forecastPeakTime?: string | null;
    forecastPeakRatio: number | null;
  } | null;
  elevationM: number | null;
  populationDensityPerSqKm: number | null;
  drainageCapacity: number | null;
}

export interface FloodConfidenceInput {
  rainfallStatus: FloodDataStatus;
  dischargeStatus: FloodDataStatus;
  elevationSource: FloodElevationSource;
  hasRainfall: boolean;
  hasDischarge: boolean;
  hasElevation: boolean;
  hasPopulation: boolean;
  hasDrainage: boolean;
  cwcConfigured: boolean;
  imdConfigured: boolean;
}

export interface FloodScenarioComputationInput {
  station: FloodStation | null;
  rainfall24hMm: number | null;
  rainfall72hMm: number | null;
  forecast24hMm: number | null;
  dischargeAnomalyRatio: number | null;
  elevationM: number | null;
  populationDensityPerSqKm: number | null;
  drainageCapacity: number | null;
}

export interface FloodExposureEstimate {
  floodplainPopulation: number;
  exposureFraction: number;
  exposedPopulation: number;
  exposedAreaSqKm: number;
  confidence: FloodConfidenceLabel;
  method: string;
}

export interface FloodHistoricalEventComparison {
  year: number;
  label: string;
  severityIndex: number | null;
  comparable: boolean;
  comparison: string;
  source: string;
  rainfall24hMm: number | null;
  fatalities: number | null;
  affected: number | null;
}

export interface FloodHistoricalComparison {
  currentSeverityIndex: number | null;
  closestAnalog: { year: number; label: string; severityIndex: number; difference: number } | null;
  events: FloodHistoricalEventComparison[];
  note: string;
}

export type FloodConfidenceKey =
  | 'rainfallFreshness'
  | 'dischargeFreshness'
  | 'elevation'
  | 'completeness'
  | 'sourceReliability';

export interface FloodConfidenceComponent {
  key: FloodConfidenceKey;
  label: string;
  weight: number;
  score: number;
  contribution: number;
  detail: string;
}

export interface FloodDataConfidence {
  score: number;
  label: FloodConfidenceLabel;
  components: FloodConfidenceComponent[];
  note: string;
}

export interface FloodSourceProvenance {
  provider: string;
  product: string;
  sourceUrl: string;
  retrievedAt: string | null;
  dataTime: string | null;
  freshness: 'fresh' | 'stale' | 'unknown' | 'unavailable';
  delivery: 'live' | 'cache' | 'unavailable';
  note?: string;
}

export interface FloodStationAssessment {
  station: FloodStation;
  generatedAt: string;
  rainfall: FloodRainfallAnalysis | null;
  discharge: FloodDischargeAnalysis | null;
  elevationM: number | null;
  elevationSource: FloodElevationSource;
  risk: FloodRiskAssessment;
  exposure: FloodExposureEstimate;
  historical: FloodHistoricalComparison;
  confidence: FloodDataConfidence;
  provenance: {
    rainfall: FloodSourceProvenance;
    discharge: FloodSourceProvenance;
    elevation: FloodSourceProvenance;
  };
}

export interface FloodSourceStatus {
  name: string;
  product: string;
  status: FloodDataStatus;
  url: string;
  note: string;
}

export interface FloodOverviewSummary {
  stationsMonitored: number;
  stationsOnline: number;
  stationsOffline: number;
  criticalCount: number;
  highCount: number;
  moderateCount: number;
  lowCount: number;
  unknownCount: number;
  highestRisk: { stationId: string; stationName: string; state: string; score: number; level: FloodRiskLevel } | null;
  peakRainfall24h: { stationId: string; stationName: string; state: string; mm: number } | null;
  totalExposedPopulation: number;
  averageConfidenceScore: number;
}

export interface FloodMethodology {
  weights: Record<FloodFactorKey, number>;
  riskThresholds: { critical: number; high: number; moderate: number };
  exposureCurve: { score: number; fraction: number }[];
  notes: string[];
}

export interface FloodOverviewResponse {
  status: 'success';
  generatedAt: string;
  summary: FloodOverviewSummary;
  stations: FloodStationAssessment[];
  sources: FloodSourceStatus[];
  methodology: FloodMethodology;
  disclaimer: string;
}

export interface FloodScenarioInput {
  stationId?: string;
  rainfall24hMm?: number;
  rainfall72hMm?: number;
  forecast24hMm?: number;
  dischargeAnomalyRatio?: number;
  elevationM?: number;
  populationDensityPerSqKm?: number;
  drainageCapacity?: number;
}

export interface FloodScenarioResult {
  simulated: true;
  input: FloodScenarioInput;
  baselineStationId: string | null;
  risk: FloodRiskAssessment;
  exposure: FloodExposureEstimate | null;
  note: string;
}
