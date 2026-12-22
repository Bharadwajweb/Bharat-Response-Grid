// ─── BRG Fire Intelligence Types ───
export type FireDataStatus = 'LIVE' | 'CACHED' | 'STALE' | 'OFFLINE';
export type FireRiskLevel = 'critical' | 'high' | 'moderate' | 'low' | 'unknown';
export type FireConfidenceLabel = 'High' | 'Moderate' | 'Low' | 'Very low';
export type FireDetectionConfidence = 'low' | 'nominal' | 'high' | 'unknown';

export interface FireHotspot {
  lat: number;
  lng: number;
  acquiredAt: string;
  confidence: FireDetectionConfidence;
  frp: number | null;
  daynight: 'D' | 'N' | 'U';
  satellite: string | null;
}

export interface FireSettlement {
  id: string;
  name: string;
  state: string;
  lat: number;
  lng: number;
  /** Approximate Census 2011 urban agglomeration / city population — planning reference. */
  population: number;
}

export interface FireNearestSettlement {
  id: string;
  name: string;
  state: string;
  distanceKm: number;
  population: number;
}

export interface FireClusterDraft {
  id: string;
  centroid: [number, number];
  hotspotCount: number;
  highConfidenceCount: number;
  nominalConfidenceCount: number;
  lowConfidenceCount: number;
  totalFrp: number;
  maxFrp: number;
  earliestAt: string;
  latestAt: string;
  nightCount: number;
  radiusKm: number;
}

export type FireFactorKey = 'fireIntensity' | 'clusterSize' | 'detectionConfidence' | 'settlementProximity' | 'populationExposure';

export interface FireRiskFactor {
  key: FireFactorKey;
  label: string;
  weight: number;
  rawScore: number | null;
  effectiveWeight: number | null;
  weightedScore: number | null;
  explanation: string;
  missing: boolean;
}

export interface FireRiskAssessment {
  score: number | null;
  level: FireRiskLevel;
  label: string;
  factors: FireRiskFactor[];
  missingInputs: string[];
  weightsNormalised: boolean;
  summary: string;
}

export interface FireCluster extends FireClusterDraft {
  nearestSettlement: FireNearestSettlement | null;
  risk: FireRiskAssessment;
}

export interface FireEventSummary {
  id: string;
  eventId: number;
  episodeId: number;
  name: string;
  glide: string | null;
  alertLevel: string;
  areaHectares: number | null;
  country: string | null;
  fromDate: string;
  toDate: string;
  modifiedAt: string | null;
  source: string;
  reportUrl: string;
  centroid: [number, number];
  nearestSettlement: FireNearestSettlement | null;
  status: FireDataStatus;
}

export interface FireTemporalDay {
  date: string;
  detections: number;
  highConfidence: number;
  night: number;
  totalFrp: number;
}

export interface FireSourceStatus {
  name: string;
  product: string;
  status: FireDataStatus;
  url: string;
  note: string;
}

export interface FireMethodology {
  weights: Record<FireFactorKey, number>;
  riskThresholds: { critical: number; high: number; moderate: number };
  clusterCellDegrees: number;
  topClusterLimit: number;
  notes: string[];
}

export interface FireHotspotSummary {
  total: number;
  filtered: number;
  status: FireDataStatus;
  dataTime: string | null;
  highConfidence: number;
  nominalConfidence: number;
  nightDetections: number;
  peakFrp: number | null;
}

export interface FireOverviewResponse {
  status: 'success';
  generatedAt: string;
  hotspots: FireHotspotSummary;
  /** India-bounding detections for the map layer (sorted by FRP, capped for payload size). */
  hotspotPoints: FireHotspot[];
  clusters: FireCluster[];
  clusterSummary: { total: number; returned: number };
  temporal: FireTemporalDay[];
  events: FireEventSummary[];
  eventStatus: FireDataStatus;
  confidence: { score: number; label: FireConfidenceLabel; notes: string[] };
  sources: FireSourceStatus[];
  methodology: FireMethodology;
  disclaimer: string;
}
